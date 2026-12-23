param(
  [int]$Port = 8765
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
}

$Listeners = @()
foreach ($Addr in @([System.Net.IPAddress]::Loopback, [System.Net.IPAddress]::IPv6Loopback)) {
  try {
    $L = New-Object System.Net.Sockets.TcpListener($Addr, $Port)
    $L.Start()
    $Listeners += $L
  }
  catch {
    # Ignore if IPv6 is unavailable or one loopback binding fails
  }
}

if ($Listeners.Count -eq 0) {
  throw "Failed to bind port $Port on loopback."
}

Write-Host "Serving Free Food Calendar from $Root at http://localhost:$Port/"
Write-Host "Press Ctrl+C to stop."

function Send-HttpResponse {
  param(
    [System.Net.Sockets.NetworkStream]$Stream,
    [int]$StatusCode,
    [string]$StatusText,
    [string]$ContentType,
    [byte[]]$Body
  )
  $Header = "HTTP/1.1 $StatusCode $StatusText`r`nContent-Type: $ContentType`r`nContent-Length: $($Body.Length)`r`nConnection: close`r`nCache-Control: no-cache`r`n`r`n"
  $HeaderBytes = [System.Text.Encoding]::ASCII.GetBytes($Header)
  $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
  if ($Body.Length -gt 0) {
    $Stream.Write($Body, 0, $Body.Length)
  }
  $Stream.Flush()
}

try {
  while ($true) {
    $Handled = $false
    foreach ($L in $Listeners) {
      if ($L.Pending()) {
        $Handled = $true
        $Client = $L.AcceptTcpClient()
        try {
          $Stream = $Client.GetStream()
          $Stream.ReadTimeout = 3000
          $Reader = New-Object System.IO.StreamReader($Stream, [System.Text.Encoding]::ASCII, $false, 4096, $true)
          $RequestLine = $Reader.ReadLine()
          while ($true) {
            $Line = $Reader.ReadLine()
            if ([string]::IsNullOrEmpty($Line)) { break }
          }

          if (-not [string]::IsNullOrWhiteSpace($RequestLine)) {
            $Parts = $RequestLine.Split(" ")
            $RawUrl = if ($Parts.Length -ge 2) { $Parts[1] } else { "/" }
            $ReqPath = ($RawUrl -split "\?", 2)[0]
            $ReqPath = [System.Uri]::UnescapeDataString($ReqPath)
            if ($ReqPath -eq "/") { $ReqPath = "/index.html" }

            $RelPath = $ReqPath.TrimStart("/") -replace "/", "\"
            $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $RelPath))

            if (-not $FullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $FullPath -PathType Leaf)) {
              $Bytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
              Send-HttpResponse -Stream $Stream -StatusCode 404 -StatusText "Not Found" -ContentType "text/plain; charset=utf-8" -Body $Bytes
            }
            else {
              $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
              $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
              $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
              Send-HttpResponse -Stream $Stream -StatusCode 200 -StatusText "OK" -ContentType $ContentType -Body $Bytes
            }
          }
        }
        catch {
          # Ignore transient client disconnect
        }
        finally {
          $Client.Close()
        }
      }
    }
    if (-not $Handled) {
      Start-Sleep -Milliseconds 15
    }
  }
}
finally {
  foreach ($L in $Listeners) {
    $L.Stop()
  }
}
