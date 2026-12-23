(() => {
  "use strict";

  const DATA = window.FREE_BITES_DATA;
  const STORAGE_KEYS = {
    saved: "freeBites_savedIds_v1",
    claimed: "freeBites_claimedByDate_v1",
    custom: "freeBites_customDeals_v1"
  };

  const TYPE_LABELS = {
    "free-no-purchase": "Truly Free",
    "free-with-purchase": "Free w/ Purchase",
    "bogo-discount": "BOGO / Drop"
  };

  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const WEEKDAY_NAMES = [
    "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"
  ];

  // Safe localStorage helpers
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota / private-browsing failures
    }
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseISODate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function toMonthDay(date) {
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${m}-${d}`;
  }

  // Application state
  const todayDate = new Date();
  const todayISO = toISODate(todayDate);

  const state = {
    viewYear: todayDate.getFullYear(),
    viewMonth: todayDate.getMonth(), // 0-indexed
    selectedISO: todayISO,
    searchQuery: "",
    typeFilter: "all",
    categoryFilter: "all",
    hideClaimedToday: false,
    savedIds: new Set(loadJSON(STORAGE_KEYS.saved, [])),
    claimedByDate: loadJSON(STORAGE_KEYS.claimed, {}),
    customDeals: loadJSON(STORAGE_KEYS.custom, [])
  };

  // DOM refs
  const els = {
    monthTitle: document.getElementById("monthTitle"),
    calendarGrid: document.getElementById("calendarGrid"),
    prevMonthBtn: document.getElementById("prevMonthBtn"),
    nextMonthBtn: document.getElementById("nextMonthBtn"),
    todayBtn: document.getElementById("todayBtn"),
    searchInput: document.getElementById("searchInput"),
    categoryFilter: document.getElementById("categoryFilter"),
    filterChips: Array.from(document.querySelectorAll(".filter-group .chip")),
    detailDateBadge: document.getElementById("detailDateBadge"),
    detailDateTitle: document.getElementById("detailDateTitle"),
    detailCountPill: document.getElementById("detailCountPill"),
    holidayBanner: document.getElementById("holidayBanner"),
    hideClaimedToggle: document.getElementById("hideClaimedToggle"),
    dealsList: document.getElementById("dealsList"),
    welcomeDealsBtn: document.getElementById("welcomeDealsBtn"),
    welcomeModal: document.getElementById("welcomeModal"),
    welcomeDealsContainer: document.getElementById("welcomeDealsContainer"),
    addDealBtn: document.getElementById("addDealBtn"),
    addDealModal: document.getElementById("addDealModal"),
    addDealForm: document.getElementById("addDealForm"),
    customDate: document.getElementById("customDate"),
    toast: document.getElementById("toast")
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 2200);
  }

  function getAllDeals() {
    return [...DATA.deals, ...state.customDeals];
  }

  function isDealActiveOnDate(deal, iso, dayOfWeek) {
    if (deal.scheduleType === "exact") {
      return Array.isArray(deal.dates) && deal.dates.includes(iso);
    }
    if (deal.scheduleType === "range") {
      return iso >= deal.startDate && iso <= deal.endDate;
    }
    if (deal.scheduleType === "weekly") {
      return Array.isArray(deal.daysOfWeek) && deal.daysOfWeek.includes(dayOfWeek);
    }
    return false;
  }

  function matchesFilters(deal) {
    if (state.typeFilter === "saved") {
      if (!state.savedIds.has(deal.id)) return false;
    } else if (state.typeFilter === "limited-edition") {
      if (!deal.isLimitedEdition) return false;
    } else if (state.typeFilter !== "all" && deal.type !== state.typeFilter) {
      return false;
    }

    if (state.categoryFilter !== "all" && deal.category !== state.categoryFilter) {
      return false;
    }

    if (state.searchQuery.trim() !== "") {
      const q = state.searchQuery.trim().toLowerCase();
      const haystack = `${deal.brand} ${deal.title} ${deal.description} ${deal.requirement} ${deal.code || ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  }

  function getDealsForDate(iso) {
    const d = parseISODate(iso);
    const dow = d.getDay();
    return getAllDeals()
      .filter((deal) => isDealActiveOnDate(deal, iso, dow) && matchesFilters(deal))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }

  function isClaimedOnDate(dealId, iso) {
    const list = state.claimedByDate[iso];
    return Array.isArray(list) && list.includes(dealId);
  }

  function toggleClaimed(dealId, iso) {
    const current = Array.isArray(state.claimedByDate[iso]) ? [...state.claimedByDate[iso]] : [];
    const idx = current.indexOf(dealId);
    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push(dealId);
    }
    if (current.length === 0) {
      delete state.claimedByDate[iso];
    } else {
      state.claimedByDate[iso] = current;
    }
    saveJSON(STORAGE_KEYS.claimed, state.claimedByDate);
    renderAll();
  }

  function toggleSaved(dealId) {
    if (state.savedIds.has(dealId)) {
      state.savedIds.delete(dealId);
      showToast("Removed from Saved deals");
    } else {
      state.savedIds.add(dealId);
      showToast("Saved deal to favorites");
    }
    saveJSON(STORAGE_KEYS.saved, Array.from(state.savedIds));
    renderAll();
  }

  function deleteCustomDeal(dealId) {
    state.customDeals = state.customDeals.filter((d) => d.id !== dealId);
    saveJSON(STORAGE_KEYS.custom, state.customDeals);
    state.savedIds.delete(dealId);
    saveJSON(STORAGE_KEYS.saved, Array.from(state.savedIds));
    showToast("Custom deal deleted");
    renderAll();
  }

  function renderCalendar() {
    els.monthTitle.textContent = `${MONTH_NAMES[state.viewMonth]} ${state.viewYear}`;
    els.calendarGrid.innerHTML = "";

    const firstOfMonth = new Date(state.viewYear, state.viewMonth, 1);
    const startOffset = firstOfMonth.getDay(); // 0 (Sun) - 6 (Sat)
    const daysInMonth = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < totalCells; i++) {
      const cellDate = new Date(state.viewYear, state.viewMonth, 1 - startOffset + i);
      const iso = toISODate(cellDate);
      const isOutside = cellDate.getMonth() !== state.viewMonth;
      const isToday = iso === todayISO;
      const isSelected = iso === state.selectedISO;
      const holiday = DATA.foodHolidays[toMonthDay(cellDate)];
      const deals = getDealsForDate(iso);

      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "day-cell";
      if (isOutside) cell.classList.add("is-outside");
      if (isToday) cell.classList.add("is-today");
      if (isSelected) cell.classList.add("is-selected");
      cell.dataset.iso = iso;
      cell.setAttribute("role", "gridcell");
      cell.setAttribute(
        "aria-label",
        `${MONTH_NAMES[cellDate.getMonth()]} ${cellDate.getDate()}, ${cellDate.getFullYear()}, ${deals.length} ${deals.length === 1 ? "deal" : "deals"}${holiday ? `, ${holiday}` : ""}`
      );
      if (isSelected) cell.setAttribute("aria-selected", "true");

      // Top row
      const top = document.createElement("div");
      top.className = "day-top";

      const numWrap = document.createElement("div");
      numWrap.style.display = "flex";
      numWrap.style.alignItems = "center";
      numWrap.style.gap = "4px";

      const num = document.createElement("span");
      num.className = "day-num";
      num.textContent = String(cellDate.getDate());
      numWrap.appendChild(num);

      if (isToday) {
        const tag = document.createElement("span");
        tag.className = "day-today-tag";
        tag.textContent = "Today";
        numWrap.appendChild(tag);
      }

      const count = document.createElement("span");
      count.className = "day-count";
      count.textContent = deals.length === 1 ? "1 deal" : `${deals.length} deals`;

      top.appendChild(numWrap);
      top.appendChild(count);
      cell.appendChild(top);

      // Optional food holiday
      if (holiday) {
        const hol = document.createElement("div");
        hol.className = "day-holiday";
        hol.textContent = `🎉 ${holiday}`;
        hol.title = holiday;
        cell.appendChild(hol);
      }

      // Top deal mini pills (up to 2 so layout stays crisp)
      const pills = document.createElement("div");
      pills.className = "day-pills";
      const visibleDeals = deals.slice(0, holiday ? 2 : 3);
      for (const deal of visibleDeals) {
        const pill = document.createElement("div");
        pill.className = `mini-deal type-${deal.type}`;
        pill.textContent = `${deal.emoji} ${deal.brand}`;
        pill.title = `${deal.brand}: ${deal.title}`;
        pills.appendChild(pill);
      }

      if (deals.length > visibleDeals.length) {
        const more = document.createElement("div");
        more.className = "day-more";
        more.textContent = `+${deals.length - visibleDeals.length} more`;
        pills.appendChild(more);
      }

      cell.appendChild(pills);
      cell.addEventListener("click", () => selectDate(iso));
      fragment.appendChild(cell);
    }

    els.calendarGrid.appendChild(fragment);
  }

  function renderDetails() {
    const selectedDate = parseISODate(state.selectedISO);
    const weekday = WEEKDAY_NAMES[selectedDate.getDay()];
    const monthName = MONTH_NAMES[selectedDate.getMonth()];

    els.detailDateTitle.textContent = `${weekday}, ${monthName} ${selectedDate.getDate()}, ${selectedDate.getFullYear()}`;
    if (state.selectedISO === todayISO) {
      els.detailDateBadge.textContent = "Today in USA";
    } else if (state.selectedISO > todayISO) {
      els.detailDateBadge.textContent = "Upcoming Day";
    } else {
      els.detailDateBadge.textContent = "Past Day";
    }

    const holiday = DATA.foodHolidays[toMonthDay(selectedDate)];
    if (holiday) {
      els.holidayBanner.textContent = `🎉 Food Holiday: ${holiday} — look for themed giveaways & specials below!`;
      els.holidayBanner.classList.remove("hidden");
    } else {
      els.holidayBanner.classList.add("hidden");
    }

    let deals = getDealsForDate(state.selectedISO);
    const totalBeforeClaimFilter = deals.length;
    if (state.hideClaimedToday) {
      deals = deals.filter((d) => !isClaimedOnDate(d.id, state.selectedISO));
    }

    els.detailCountPill.textContent = `${totalBeforeClaimFilter} ${totalBeforeClaimFilter === 1 ? "deal" : "deals"}`;
    els.dealsList.innerHTML = "";

    if (deals.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = totalBeforeClaimFilter > 0
        ? `<p><strong>All ${totalBeforeClaimFilter} deals on this day are marked claimed!</strong></p><p>Uncheck "Hide claimed today" to view them again.</p>`
        : `<p><strong>No matching deals found for this day.</strong></p><p>Try clearing filters or click <em>+ Add Local Deal</em> to log one.</p>`;
      els.dealsList.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const deal of deals) {
      const card = document.createElement("article");
      card.className = "deal-card";
      const claimed = isClaimedOnDate(deal.id, state.selectedISO);
      const saved = state.savedIds.has(deal.id);
      if (claimed) card.classList.add("is-claimed");

      const isDated = deal.scheduleType === "exact" || deal.scheduleType === "range";
      const limitedBadge = deal.isLimitedEdition
        ? `<span class="meta-pill meta-pill-limited">✨ Limited Edition${deal.type === "free-with-purchase" ? " w/ Purchase" : ""}</span>`
        : "";

      card.innerHTML = `
        <div class="deal-card-top">
          <div class="deal-brand-row">
            <div class="brand-avatar" aria-hidden="true">${escapeHTML(deal.emoji || "🍽️")}</div>
            <div>
              <div class="deal-brand">${escapeHTML(deal.brand)}</div>
              <h3 class="deal-title">${escapeHTML(deal.title)}</h3>
            </div>
          </div>
          <span class="badge badge-${deal.type}">${TYPE_LABELS[deal.type] || "Deal"}</span>
        </div>
        <p class="deal-desc">${escapeHTML(deal.description)}</p>
        <div class="deal-meta">
          ${limitedBadge}
          <span class="meta-pill ${isDated ? "meta-pill-dated" : ""}">📅 ${escapeHTML(deal.cadenceLabel)}</span>
          <span class="meta-pill">📋 ${escapeHTML(deal.requirement)}</span>
        </div>
      `;

      const actions = document.createElement("div");
      actions.className = "deal-actions";

      if (deal.code) {
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "action-btn action-btn-code";
        copyBtn.textContent = `Copy Code: ${deal.code}`;
        copyBtn.addEventListener("click", () => copyPromoCode(deal.code));
        actions.appendChild(copyBtn);
      }

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = `action-btn${saved ? " is-active" : ""}`;
      saveBtn.textContent = saved ? "★ Saved" : "☆ Save";
      saveBtn.addEventListener("click", () => toggleSaved(deal.id));
      actions.appendChild(saveBtn);

      const claimBtn = document.createElement("button");
      claimBtn.type = "button";
      claimBtn.className = `action-btn${claimed ? " is-active" : ""}`;
      claimBtn.textContent = claimed ? "✓ Claimed" : "Mark Claimed";
      claimBtn.addEventListener("click", () => toggleClaimed(deal.id, state.selectedISO));
      actions.appendChild(claimBtn);

      if (deal.isCustom) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "action-btn";
        delBtn.textContent = "🗑 Remove";
        delBtn.addEventListener("click", () => deleteCustomDeal(deal.id));
        actions.appendChild(delBtn);
      }

      card.appendChild(actions);
      fragment.appendChild(card);
    }

    els.dealsList.appendChild(fragment);
  }

  function renderWelcomeDeals() {
    els.welcomeDealsContainer.innerHTML = "";
    const fragment = document.createDocumentFragment();
    for (const item of DATA.anytimeDeals) {
      const card = document.createElement("article");
      card.className = "deal-card";
      card.innerHTML = `
        <div class="deal-card-top">
          <div class="deal-brand-row">
            <div class="brand-avatar" aria-hidden="true">${escapeHTML(item.emoji)}</div>
            <div>
              <div class="deal-brand">${escapeHTML(item.brand)}</div>
              <h3 class="deal-title">${escapeHTML(item.title)}</h3>
            </div>
          </div>
        </div>
        <div class="deal-meta" style="margin-top:6px;">
          <span class="meta-pill meta-pill-dated">${escapeHTML(item.badge)}</span>
        </div>
        <p class="deal-desc" style="margin-bottom:0;">${escapeHTML(item.details)}</p>
      `;
      fragment.appendChild(card);
    }
    els.welcomeDealsContainer.appendChild(fragment);
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  async function copyPromoCode(code) {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Copied promo code "${code}"`);
    } catch {
      showToast(`Promo code: ${code}`);
    }
  }

  function selectDate(iso) {
    const d = parseISODate(iso);
    state.selectedISO = iso;
    state.viewYear = d.getFullYear();
    state.viewMonth = d.getMonth();
    renderAll();
  }

  function shiftMonth(delta) {
    const next = new Date(state.viewYear, state.viewMonth + delta, 1);
    state.viewYear = next.getFullYear();
    state.viewMonth = next.getMonth();
    renderAll();
  }

  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.remove("hidden");
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add("hidden");
  }

  function renderAll() {
    renderCalendar();
    renderDetails();
  }

  // Event listeners
  els.prevMonthBtn.addEventListener("click", () => shiftMonth(-1));
  els.nextMonthBtn.addEventListener("click", () => shiftMonth(1));

  els.todayBtn.addEventListener("click", () => {
    selectDate(todayISO);
    showToast("Jumped to Today");
  });

  els.searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderAll();
  });

  els.categoryFilter.addEventListener("change", (e) => {
    state.categoryFilter = e.target.value;
    renderAll();
  });

  els.filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      els.filterChips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      state.typeFilter = chip.dataset.type;
      renderAll();
    });
  });

  els.hideClaimedToggle.addEventListener("change", (e) => {
    state.hideClaimedToday = e.target.checked;
    renderDetails();
  });

  els.welcomeDealsBtn.addEventListener("click", () => openModal("welcomeModal"));

  els.addDealBtn.addEventListener("click", () => {
    els.customDate.value = state.selectedISO;
    openModal("addDealModal");
  });

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });

  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) {
        backdrop.classList.add("hidden");
      }
    });
  });

  els.addDealForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const brand = document.getElementById("customBrand").value.trim();
    const title = document.getElementById("customTitle").value.trim();
    const type = document.getElementById("customType").value;
    const category = document.getElementById("customCategory").value;
    const date = document.getElementById("customDate").value;
    const code = document.getElementById("customCode").value.trim();
    const details = document.getElementById("customDetails").value.trim();
    const isLimitedEdition = document.getElementById("customLimited").checked;

    if (!brand || !title || !date) return;

    const newDeal = {
      id: `custom-${Date.now()}`,
      brand,
      emoji: isLimitedEdition ? "🎁" : "📍",
      title,
      type,
      category,
      isLimitedEdition,
      scheduleType: "exact",
      dates: [date],
      cadenceLabel: `${date} (Local Custom)`,
      requirement: "User-added local deal",
      description: details || "Custom local food deal added to your personal calendar.",
      code: code || null,
      priority: 105,
      isCustom: true
    };

    state.customDeals.push(newDeal);
    saveJSON(STORAGE_KEYS.custom, state.customDeals);
    els.addDealForm.reset();
    closeModal("addDealModal");
    selectDate(date);
    showToast(`Added "${title}" to ${date}`);
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

    if (e.key === "Escape") {
      closeModal("welcomeModal");
      closeModal("addDealModal");
      return;
    }

    if (e.key === "/" && !isTyping) {
      e.preventDefault();
      els.searchInput.focus();
      return;
    }

    if (!isTyping && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown")) {
      // Only navigate calendar days when no modal is open
      if (!els.welcomeModal.classList.contains("hidden") || !els.addDealModal.classList.contains("hidden")) {
        return;
      }
      e.preventDefault();
      const deltaMap = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      const cur = parseISODate(state.selectedISO);
      cur.setDate(cur.getDate() + deltaMap[e.key]);
      selectDate(toISODate(cur));
    }
  });

  // Initialize
  renderWelcomeDeals();
  renderAll();
})();
