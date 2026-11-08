# GrayGuse 1.1 - administrator signing tool (Windows PowerShell 5.1 or later).
#   -Action MakeKey   : creates the Ed25519 update signing key in %USERPROFILE%\GrayGuse-Signing (once).
#                       The PRIVATE key never leaves this PC and is protected by a signing passphrase.
#                       update-key.pem (PUBLIC) goes into the terminal's install folder.
#   -Action NewUpdate : writes GRAYGUSE-UPDATE (update.json + update.json.sig [+ package]) to a USB drive and
#                       adds a line to the signing record (signing-record.csv) for the Administration manual.
# Needs OpenSSL 3 - included with Git for Windows (https://git-scm.com/download/win).
param([ValidateSet('MakeKey', 'NewUpdate')][string]$Action = 'NewUpdate')
$ErrorActionPreference = 'Stop'
$Home2 = Join-Path $env:USERPROFILE 'GrayGuse-Signing'
$Priv = Join-Path $Home2 'update-signing-key.PRIVATE.pem'
$Pub = Join-Path $Home2 'update-key.pem'
$Record = Join-Path $Home2 'signing-record.csv'

function Find-OpenSsl {
  $c = @("$env:ProgramFiles\Git\usr\bin\openssl.exe", "$env:ProgramFiles\Git\mingw64\bin\openssl.exe", "${env:ProgramFiles(x86)}\Git\usr\bin\openssl.exe")
  $onPath = Get-Command openssl.exe -ErrorAction SilentlyContinue
  if ($onPath) { $c = @($onPath.Source) + $c }
  foreach ($p in $c) {
    if ($p -and (Test-Path $p)) {
      $v = & $p version 2>$null
      if ($v -match 'OpenSSL ([3-9])\.') { return $p }
    }
  }
  throw 'OpenSSL 3 not found. Install Git for Windows (git-scm.com), then run this again.'
}
function Fingerprint([string]$pubPem) {
  $der = Join-Path $env:TEMP 'gg-pub.der'
  & $script:ssl pkey -pubin -in $pubPem -outform DER -out $der | Out-Null
  $h = (Get-FileHash -Algorithm SHA256 $der).Hash.Substring(0, 16)
  Remove-Item $der -Force
  return $h
}
function Ask([string]$q, [string]$default = '') {
  $a = Read-Host ($(if ($default) { "$q [$default]" } else { $q }))
  if (-not $a) { return $default } else { return $a.Trim() }
}

$script:ssl = Find-OpenSsl
Write-Host "OpenSSL: $script:ssl"

if ($Action -eq 'MakeKey') {
  if (Test-Path $Priv) { throw "A signing key already exists: $Priv  (delete it only if you are replacing the key on every terminal)" }
  New-Item -ItemType Directory -Force $Home2 | Out-Null
  Write-Host ''
  Write-Host 'Choose a SIGNING PASSPHRASE (asked twice). You need it every time you sign an update.' -ForegroundColor Yellow
  & $script:ssl genpkey -algorithm ed25519 -aes-256-cbc -out $Priv
  if ($LASTEXITCODE -ne 0) { throw 'Key not created.' }
  & $script:ssl pkey -in $Priv -pubout -out $Pub
  if ($LASTEXITCODE -ne 0) { throw 'Public key not written.' }
  # Only the current Windows user may read the private key.
  icacls $Priv /inheritance:r /grant:r "$($env:USERNAME):(R,W)" | Out-Null
  $fp = Fingerprint $Pub
  Write-Host ''
  Write-Host "PRIVATE key (stays on this PC, back it up offline): $Priv" -ForegroundColor Red
  Write-Host "PUBLIC key  (copy into GRAYGUSE-1.1-INSTALL on the install USB): $Pub" -ForegroundColor Green
  Write-Host "Key fingerprint: $fp   <- write this in the Administration manual, section 'Update key'." -ForegroundColor Green
  explorer.exe $Home2
  exit 0
}

# ---------------------------------------------------------------- NewUpdate
if (-not (Test-Path $Priv)) { throw 'No signing key on this PC. Run MAKE-SIGNING-KEY.cmd first.' }
$drives = Get-CimInstance Win32_LogicalDisk | Where-Object { $_.DriveType -eq 2 }
if (-not $drives) { throw 'No USB drive found. Insert the update USB drive (FAT32 or exFAT).' }
Write-Host 'USB drives:'; $drives | ForEach-Object { Write-Host "  $($_.DeviceID) $($_.VolumeName)" }
$drive = Ask 'Write the update to drive' $drives[0].DeviceID
$out = Join-Path ($drive.TrimEnd('\') + '\') 'GRAYGUSE-UPDATE'

$id = Ask 'Request / change reference (e.g. REQ-2026-0001)'
if ($id -notmatch '^[A-Za-z0-9._-]{1,64}$') { throw 'Reference: letters, digits, . _ - only.' }
$terminal = Ask 'Terminal ID (SysFunc > Maintenance), or ANY for every terminal' 'ANY'
$desc = Ask 'What it does (one line)'
if (-not $desc) { throw 'Description required.' }

$manifest = [ordered]@{ format = 'grayguse-update/1'; id = $id; created = (Get-Date -Format 'yyyy-MM-ddTHH:mm:sszzz'); terminal = $terminal; description = $desc }

$deb = Ask 'New GrayGuse package (path to grayguse_X.Y.Z_amd64.deb), or Enter for none'
if ($deb) {
  $deb = $deb.Trim('"')
  if (-not (Test-Path $deb)) { throw "Not found: $deb" }
  $name = Split-Path $deb -Leaf
  if ($name -notmatch '^grayguse_([0-9][0-9A-Za-z.~+-]*)_amd64\.deb$') { throw 'The package must be named grayguse_<version>_amd64.deb' }
  $ver = $Matches[1]
  $manifest.package = [ordered]@{ file = $name; sha256 = (Get-FileHash -Algorithm SHA256 $deb).Hash.ToLower(); version = $ver }
}
$settings = @()
while ($true) {
  $u = Ask 'User number for a time zone change (1-5), or Enter to finish'
  if (-not $u) { break }
  if ($u -notmatch '^[1-5]$') { Write-Host 'User number 1-5.'; continue }
  $tz = Ask "Time zone for User $u (e.g. Australia/Perth, Australia/Darwin, Australia/Brisbane, Pacific/Auckland, UTC)"
  $settings += [ordered]@{ user = [int]$u; timeZone = $tz }
}
if ($settings.Count) { $manifest.userSettings = $settings }
if (-not $manifest.Contains('package') -and -not $settings.Count) { throw 'Nothing to update.' }

New-Item -ItemType Directory -Force $out | Out-Null
Get-ChildItem $out -File | Remove-Item -Force
$json = ($manifest | ConvertTo-Json -Depth 5)
$jsonPath = Join-Path $out 'update.json'
[IO.File]::WriteAllText($jsonPath, $json, (New-Object System.Text.UTF8Encoding($false)))
if ($deb) { Copy-Item $deb (Join-Path $out (Split-Path $deb -Leaf)) }

Write-Host ''
Write-Host 'Enter the SIGNING PASSPHRASE:' -ForegroundColor Yellow
$sig = Join-Path $out 'update.json.sig'
& $script:ssl pkeyutl -sign -inkey $Priv -rawin -in $jsonPath -out $sig
if ($LASTEXITCODE -ne 0) { Remove-Item $out -Recurse -Force; throw 'Signing failed (wrong passphrase?). Nothing was written.' }
& $script:ssl pkeyutl -verify -pubin -inkey $Pub -rawin -in $jsonPath -sigfile $sig | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Signature check failed.' }

$fp = Fingerprint $Pub
$sigShort = ((Get-FileHash -Algorithm SHA256 $sig).Hash).Substring(0, 12)
$what = @(); if ($manifest.Contains('package')) { $what += "GrayGuse $($manifest.package.version)" }; foreach ($s in $settings) { $what += "User $($s.user) TZ $($s.timeZone)" }
if (-not (Test-Path $Record)) { 'date,reference,terminal,change,key_fingerprint,signature_check,signed_by' | Out-File -Encoding utf8 $Record }
"$(Get-Date -Format 'yyyy-MM-dd HH:mm'),$id,$terminal,$($what -join ' + '),$fp,$sigShort,$env:USERNAME" | Out-File -Append -Encoding utf8 $Record
Write-Host ''
Write-Host "UPDATE READY on $drive  (${id}: $($what -join ' + '))" -ForegroundColor Green
Write-Host "Write in the signing record:  key $fp   signature check $sigShort" -ForegroundColor Green
Write-Host "On the terminal: SysFunc > Maintenance > SEARCH USB DRIVES > APPLY/INSTALL."
