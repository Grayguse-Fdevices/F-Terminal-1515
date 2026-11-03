# One-time setup (run as administrator): lets GrayGuse's F3 cut Ethernet/WLAN/cellular adapters without a UAC prompt.
#  - copies GrayGuse-NetIsolation.ps1 to %ProgramData%\GrayGuse (only Administrators/SYSTEM may change it)
#  - registers scheduled tasks \GrayGuse\Isolate and \GrayGuse\Restore running as SYSTEM
#  - allows signed-in users to RUN (not change) those two tasks
param([string]$Source = (Join-Path $PSScriptRoot 'GrayGuse-NetIsolation.ps1'), [switch]$Remove)
$ErrorActionPreference = 'Stop'
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host 'Please run this as administrator.'; Read-Host 'Press Enter'; exit 1
}
$dir = Join-Path $env:ProgramData 'GrayGuse'
$target = Join-Path $dir 'GrayGuse-NetIsolation.ps1'

if ($Remove) {
  foreach ($t in 'Isolate', 'Restore') { Unregister-ScheduledTask -TaskPath '\GrayGuse\' -TaskName $t -Confirm:$false -ErrorAction SilentlyContinue }
  Remove-Item -Force -ErrorAction SilentlyContinue $target
  Write-Host 'GrayGuse network isolation removed.'; exit 0
}

New-Item -ItemType Directory -Force -Path $dir | Out-Null
Copy-Item -Force -Path $Source -Destination $target
# Protect the script: Administrators + SYSTEM full control, everyone else read-only.
$acl = New-Object Security.AccessControl.FileSecurity
$acl.SetAccessRuleProtection($true, $false)
foreach ($id in 'BUILTIN\Administrators', 'NT AUTHORITY\SYSTEM') { $acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($id, 'FullControl', 'Allow'))) }
$acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule('BUILTIN\Users', 'ReadAndExecute', 'Allow')))
Set-Acl -Path $target -AclObject $acl

$p = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
foreach ($mode in 'Isolate', 'Restore') {
  $a = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$target`" -Mode $mode"
  Register-ScheduledTask -TaskPath '\GrayGuse\' -TaskName $mode -Action $a -Principal $p -Settings $s -Force | Out-Null
}
# Allow authenticated users to read and run (GRGX) the two tasks; only admins/SYSTEM can change them.
$svc = New-Object -ComObject 'Schedule.Service'; $svc.Connect()
$folder = $svc.GetFolder('\GrayGuse')
foreach ($mode in 'Isolate', 'Restore') { $folder.GetTask($mode).SetSecurityDescriptor('D:(A;;FA;;;SY)(A;;FA;;;BA)(A;;GRGX;;;AU)', 0) }
Write-Host 'GrayGuse network isolation installed. F3 can now cut Ethernet, WLAN and cellular adapters.'
Start-Sleep -Seconds 3
