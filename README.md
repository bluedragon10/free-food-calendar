# Free Food Calendar — Daily USA Deals

An interactive web app showing a monthly calendar and current free food deals, holiday giveaways, and recurring weekly restaurant app offers across the USA.

## Features
- **Interactive Monthly Calendar:** Browse months with food holidays highlighted (e.g., National Cookie Day, Day of the Dozens, National Cocoa Day, National Ugly Sweater Day) and daily deal badges.
- **Day Detail Drawer:** Click any date (or use Arrow keys) to inspect all active deals for that day, sorted with no-purchase-needed and dated specials first.
- **Smart Filters & Search:** Filter by *No Purchase Needed*, *Free w/ Purchase*, *BOGO & Drops*, *Saved*, or food category, and search by chain, item, or promo code (`/` shortcut).
- **Interactive Tracker:** Copy promo codes (e.g., `OURTREAT`, `12`), bookmark favorites, mark deals as claimed per day, and add your own local/regional deals (persisted in `localStorage`).
- **Anytime & Birthday Freebies:** Quick reference modal for sign-up welcome rewards and birthday club deals.

## Running Locally
Run the included PowerShell static server:
```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8765
```
Then open `http://localhost:8765/` in Chrome (or open `index.html` directly in a browser).
