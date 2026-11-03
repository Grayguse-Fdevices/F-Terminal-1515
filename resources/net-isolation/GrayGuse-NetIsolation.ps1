# GrayGuse network isolation (runs as SYSTEM via scheduled task \GrayGuse\Isolate or \GrayGuse\Restore).
# Isolate: records every enabled physical network adapter (Ethernet, WLAN, cellular/WWAN, Bluetooth PAN)
#          and disables it. Restore: re-enables exactly the adapters that were enabled before.
param([ValidateSet('Isolate', 'Restore')][string]$Mode)
$ErrorActionPreference = 'Continue'
$dir = Join-Path $env:ProgramData 'GrayGuse'
$state = Join-Path $dir 'net-state.json'
$logf = Join-Path $dir 'net-isolation.log'
function Log($m) { Add-Content -Path $logf -Value ("{0} {1}" -f (Get-Date -Format s), $m) }

if ($Mode -eq 'Isolate') {
  $enabled = @(Get-NetAdapter -Physical | Where-Object { $_.Status -ne 'Disabled' } | ForEach-Object { $_.Name })
  if (-not (Test-Path $state)) { ConvertTo-Json -InputObject @($enabled) | Set-Content -Path $state -Encoding UTF8 }
  foreach ($n in $enabled) {
    try { Disable-NetAdapter -Name $n -Confirm:$false -ErrorAction Stop; Log "disabled $n" } catch { Log "FAILED to disable ${n}: $($_.Exception.Message)" }
  }
} else {
  $names = @()
  if (Test-Path $state) { $names = @(Get-Content -Raw -Path $state | ConvertFrom-Json) }
  foreach ($n in $names) {
    try { Enable-NetAdapter -Name $n -Confirm:$false -ErrorAction Stop; Log "enabled $n" } catch { Log "FAILED to enable ${n}: $($_.Exception.Message)" }
  }
  Remove-Item -Force -ErrorAction SilentlyContinue $state
}
