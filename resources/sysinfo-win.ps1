# GrayGuse Windows system-status helper.
# Long-running process; reads one JSON request per line on stdin, writes one JSON
# response per line on stdout. Every reading is either a real Windows measurement
# or explicitly 'unavailable' with a reason - values are never invented.
# Linux builds will replace this file with a helper speaking the same protocol.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$audioError = $null
try {
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace GrayGuse {
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int _RegisterControlChangeNotify(); int _UnregisterControlChangeNotify(); int _GetChannelCount();
    int _SetMasterVolumeLevel();
    int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
    int _GetMasterVolumeLevel();
    int GetMasterVolumeLevelScalar(out float pfLevel);
    int _SetChannelVolumeLevel(); int _SetChannelVolumeLevelScalar(); int _GetChannelVolumeLevel(); int _GetChannelVolumeLevelScalar();
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
    int GetMute(out bool pbMute);
  }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice { int Activate(ref Guid id, int clsCtx, IntPtr activationParams, out IAudioEndpointVolume aev); }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator { int _EnumAudioEndpoints(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
  public static class Audio {
    static IAudioEndpointVolume Vol() {
      var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
      IMMDevice dev; Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out dev));
      IAudioEndpointVolume epv; var iid = typeof(IAudioEndpointVolume).GUID;
      Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out epv));
      return epv;
    }
    public static float GetLevel() { float v; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out v)); return v; }
    public static void SetLevel(float v) { Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(v, Guid.Empty)); }
    public static bool GetMute() { bool m; Marshal.ThrowExceptionForHR(Vol().GetMute(out m)); return m; }
    public static void SetMute(bool m) { Marshal.ThrowExceptionForHR(Vol().SetMute(m, Guid.Empty)); }
  }
}
'@
} catch { $audioError = "Core Audio unavailable: $($_.Exception.Message)" }

$radioError = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $script:asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  [Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
} catch { $radioError = "Radio API unavailable: $($_.Exception.Message)" }

function Await-WinRt($op, [Type]$resultType, [int]$timeoutMs = 5000) {
  $task = $script:asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op))
  if (-not $task.Wait($timeoutMs)) { throw 'Windows API timed out' }
  $task.Result
}

# ---------------- Beta 3: WLAN / Ethernet / Bluetooth (raw data returned; parsed by GrayGuse) ----------------
function Netsh([string[]]$a) { ((& netsh.exe @a) 2>&1 | Out-String) }

function Get-IpConfig([string]$alias) {
  try {
    $c = Get-NetIPConfiguration -InterfaceAlias $alias -ErrorAction Stop
    @{
      ipv4 = @($c.IPv4Address | ForEach-Object { "$($_.IPAddress)/$($_.PrefixLength)" })
      ipv6 = @($c.IPv6Address | ForEach-Object { "$($_.IPAddress)" })
      gateway = @($c.IPv4DefaultGateway | ForEach-Object { "$($_.NextHop)" })
      dns = @($c.DNSServer | Where-Object { $_.AddressFamily -eq 2 } | ForEach-Object { $_.ServerAddresses } | Select-Object -Unique)
    }
  } catch { $null }
}

function Get-Ethernet {
  $out = @()
  foreach ($a in (Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object { $_.PhysicalMediaType -eq '802.3' -or $_.MediaType -eq '802.3' })) {
    $st = Get-NetAdapterStatistics -Name $a.Name -ErrorAction SilentlyContinue
    $out += @{ name = $a.Name; description = $a.InterfaceDescription; status = "$($a.Status)"; linkSpeed = "$($a.LinkSpeed)"; mac = "$($a.MacAddress)";
      rxBytes = [int64]($st.ReceivedBytes); txBytes = [int64]($st.SentBytes); ip = (Get-IpConfig $a.Name) }
  }
  ,$out
}

function Get-WlanAdapter {
  $a = Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object { $_.PhysicalMediaType -match '802\.11' -or $_.NdisPhysicalMedium -eq 9 } | Select-Object -First 1
  if ($null -eq $a) { return $null }
  @{ name = $a.Name; mac = "$($a.MacAddress)"; status = "$($a.Status)"; linkSpeed = "$($a.LinkSpeed)"; ip = (Get-IpConfig $a.Name) }
}

function Add-WlanProfile([string]$xml) {
  $f = Join-Path $env:TEMP ("gg-wlan-" + [guid]::NewGuid().ToString() + '.xml')
  try {
    Set-Content -Path $f -Value $xml -Encoding UTF8
    $o = Netsh @('wlan', 'add', 'profile', "filename=$f", 'user=current')
    @{ ok = ($LASTEXITCODE -eq 0); detail = $o.Trim() }
  } finally { Remove-Item -Force -ErrorAction SilentlyContinue $f }
}

function Load-BtTypes {
  [Windows.Devices.Enumeration.DeviceInformation,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Bluetooth.BluetoothDevice,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Bluetooth.BluetoothLEDevice,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
}

function Get-BtDevices([bool]$paired) {
  if ($radioError) { throw $radioError }
  Load-BtTypes
  $T = [Windows.Devices.Enumeration.DeviceInformationCollection]
  $list = @()
  $sels = @(
    @{ kind = 'classic'; sel = [Windows.Devices.Bluetooth.BluetoothDevice]::GetDeviceSelectorFromPairingState($paired) },
    @{ kind = 'le'; sel = [Windows.Devices.Bluetooth.BluetoothLEDevice]::GetDeviceSelectorFromPairingState($paired) }
  )
  foreach ($s in $sels) {
    $found = Await-WinRt ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync($s.sel)) $T 15000
    foreach ($d in $found) { if ($d.Name) { $list += @{ id = $d.Id; name = $d.Name; kind = $s.kind; paired = $d.Pairing.IsPaired; canPair = $d.Pairing.CanPair } } }
  }
  ,$list
}

function Set-BtPairing([string]$id, [bool]$pair) {
  if ($radioError) { throw $radioError }
  Load-BtTypes
  $d = Await-WinRt ([Windows.Devices.Enumeration.DeviceInformation]::CreateFromIdAsync($id)) ([Windows.Devices.Enumeration.DeviceInformation]) 10000
  if ($pair) {
    $r = Await-WinRt ($d.Pairing.PairAsync()) ([Windows.Devices.Enumeration.DevicePairingResult]) 30000
    @{ ok = ("$($r.Status)" -eq 'Paired' -or "$($r.Status)" -eq 'AlreadyPaired'); detail = "$($r.Status)" }
  } else {
    $r = Await-WinRt ($d.Pairing.UnpairAsync()) ([Windows.Devices.Enumeration.DeviceUnpairingResult]) 15000
    @{ ok = ("$($r.Status)" -eq 'Unpaired' -or "$($r.Status)" -eq 'AlreadyUnpaired'); detail = "$($r.Status)" }
  }
}

# F3: switch Wi-Fi / Bluetooth radios. Requires Windows Settings > Privacy > Radios "Let apps control device radios".
function Set-Radio([string]$kind, [bool]$on) {
  if ($radioError) { return @{ ok = $false; detail = $radioError } }
  try {
    $access = Await-WinRt ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus])
    if ("$access" -ne 'Allowed') { return @{ ok = $false; detail = "Radio control not permitted ($access)" } }
    $list = Await-WinRt ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
    $r = $list | Where-Object { "$($_.Kind)" -eq $kind } | Select-Object -First 1
    if ($null -eq $r) { return @{ ok = $false; detail = "No $kind radio" } }
    $target = if ($on) { [Windows.Devices.Radios.RadioState]::On } else { [Windows.Devices.Radios.RadioState]::Off }
    $res = Await-WinRt ($r.SetStateAsync($target)) ([Windows.Devices.Radios.RadioAccessStatus])
    @{ ok = ("$res" -eq 'Allowed'); detail = "$kind $(if ($on) { 'ON' } else { 'OFF' }): $res" }
  } catch { @{ ok = $false; detail = "$kind switch failed: $($_.Exception.Message)" } }
}

function Disconnect-Wifi {
  $out = (& netsh.exe wlan show interfaces) 2>&1 | Out-String
  $wlanProfile = if ($out -match '(?m)^\s*Profile\s*:\s*(.*)$') { $Matches[1].Trim() } else { $null }
  & netsh.exe wlan disconnect | Out-Null
  @{ ok = ($LASTEXITCODE -eq 0); profile = $wlanProfile; detail = 'Wi-Fi disconnected (netsh)' }
}

function Connect-Wifi([string]$wlanProfile) {
  & netsh.exe wlan connect "name=$wlanProfile" | Out-Null
  @{ ok = ($LASTEXITCODE -eq 0); detail = "Wi-Fi reconnect requested ($wlanProfile)" }
}

function Unavailable([string]$reason) { @{ kind = 'unavailable'; reason = $reason } }

function Get-RadioState([string]$kind) {
  if ($radioError) { return $null }
  try {
    $t = [System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]]
    $task = $script:asTaskGeneric.MakeGenericMethod($t).Invoke($null, @([Windows.Devices.Radios.Radio]::GetRadiosAsync()))
    if (-not $task.Wait(3000)) { return $null }
    $r = $task.Result | Where-Object { "$($_.Kind)" -eq $kind } | Select-Object -First 1
    if ($null -eq $r) { return 'absent' }
    return "$($r.State)"   # On | Off | Disabled | Unknown
  } catch { return $null }
}

function Get-Volume {
  if ($audioError) { return Unavailable $audioError }
  try {
    @{ kind = 'ok'; source = 'Windows Core Audio'; value = @{ level = [int][Math]::Round([GrayGuse.Audio]::GetLevel() * 100); muted = [GrayGuse.Audio]::GetMute() } }
  } catch { Unavailable "No default audio endpoint: $($_.Exception.Message)" }
}

function Get-Wifi {
  $radio = Get-RadioState 'WiFi'
  if ($radio -eq 'absent') { return Unavailable 'No Wi-Fi adapter' }
  if ($radio -eq 'Off' -or $radio -eq 'Disabled') { return @{ kind = 'off'; source = 'Windows Radio API' } }
  try { $out = (& netsh.exe wlan show interfaces) 2>&1 | Out-String } catch { return Unavailable 'netsh failed' }
  if ($out -match 'wlansvc') { return Unavailable 'WLAN AutoConfig service not running' }
  $state = if ($out -match '(?m)^\s*State\s*:\s*(\S+)') { $Matches[1] } else { $null }
  if ($null -eq $state) { return Unavailable 'Could not read Wi-Fi state (non-English Windows output is not yet parsed)' }
  if ($state -ne 'connected') { return @{ kind = 'off'; source = 'netsh wlan' } }
  $ssid = if ($out -match '(?m)^\s*SSID\s*:\s*(.*)$') { $Matches[1].Trim() } else { '' }
  $signal = if ($out -match '(?m)^\s*Signal\s*:\s*(\d+)%') { [int]$Matches[1] } else { $null }
  @{ kind = 'ok'; source = 'netsh wlan'; value = @{ ssid = $ssid; signal = $signal } }
}

function Get-Bluetooth {
  $radio = Get-RadioState 'Bluetooth'
  if ($null -eq $radio) { return Unavailable ($(if ($radioError) { $radioError } else { 'Bluetooth state could not be read' })) }
  if ($radio -eq 'absent') { return Unavailable 'No Bluetooth adapter' }
  if ($radio -eq 'On') { return @{ kind = 'ok'; source = 'Windows Radio API'; value = @{ on = $true } } }
  if ($radio -eq 'Unknown') { return Unavailable 'Bluetooth state unknown' }
  @{ kind = 'off'; source = 'Windows Radio API' }
}

function Get-Brightness {
  try {
    $b = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
    if ($null -eq $b) { return Unavailable 'Display does not report brightness' }
    @{ kind = 'ok'; source = 'WMI'; value = @{ level = [int]$b.CurrentBrightness } }
  } catch { Unavailable 'Brightness control not supported by this display (external monitors usually need DDC/CI)' }
}

function Set-Brightness([int]$level) {
  Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop |
    Select-Object -First 1 | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]0; Brightness = [byte]$level } | Out-Null
  Get-Brightness
}

# Removable media: USB sticks / SD cards (DriveType Removable) and USB/SD-bus disks (USB hard drives report as Fixed).
function Get-RemovableDrives {
  $out = @()
  foreach ($v in (Storage\Get-Volume -ErrorAction SilentlyContinue | Where-Object { $_.DriveLetter })) {
    $bus = ''
    try { $part = Storage\Get-Partition -DriveLetter $v.DriveLetter -ErrorAction Stop; $bus = [string](Storage\Get-Disk -Number $part.DiskNumber -ErrorAction Stop).BusType } catch { }
    if ([string]$v.DriveType -eq 'Removable' -or $bus -in @('USB', 'SD', 'MMC')) {
      $out += @{ letter = [string]$v.DriveLetter; label = [string]$v.FileSystemLabel; size = [double]$v.Size; bus = $bus }
    }
  }
  ,$out
}

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $id = $null
  try {
    $req = $line | ConvertFrom-Json
    $id = $req.id
    $data = switch ($req.cmd) {
      'ping'          { 'pong' }
      'snapshot'      { @{ volume = Get-Volume; wifi = Get-Wifi; bluetooth = Get-Bluetooth; brightness = Get-Brightness } }
      'setVolume'     { if ($audioError) { Unavailable $audioError } else { [GrayGuse.Audio]::SetLevel([float]($req.level / 100.0)); Get-Volume } }
      'setMute'       { if ($audioError) { $false } else { [GrayGuse.Audio]::SetMute([bool]$req.muted); $true } }
      'setRadio'      { Set-Radio ([string]$req.kind) ([bool]$req.on) }
      'wifiDisconnect' { Disconnect-Wifi }
      'wifiConnect'   { Connect-Wifi ([string]$req.profile) }
      'wlanInterfaces' { @{ text = (Netsh @('wlan', 'show', 'interfaces')); adapter = (Get-WlanAdapter) } }
      'wlanNetworks'  { @{ text = (Netsh @('wlan', 'show', 'networks', 'mode=bssid')) } }
      'wlanProfiles'  { @{ text = (Netsh @('wlan', 'show', 'profiles')) } }
      'wlanConnectTo' { $o = Netsh @('wlan', 'connect', "name=$([string]$req.profile)", "ssid=$([string]$req.ssid)"); @{ ok = ($LASTEXITCODE -eq 0); detail = $o.Trim() } }
      'wlanAddProfile' { Add-WlanProfile ([string]$req.xml) }
      'wlanDeleteProfile' { $o = Netsh @('wlan', 'delete', 'profile', "name=$([string]$req.profile)"); @{ ok = ($LASTEXITCODE -eq 0); detail = $o.Trim() } }
      'drives'        { @{ drives = (Get-RemovableDrives) } }
      'ethernet'      { @{ adapters = (Get-Ethernet) } }
      'btDevices'     { @{ devices = (Get-BtDevices ([bool]$req.paired)) } }
      'btPair'        { Set-BtPairing ([string]$req.id) $true }
      'btUnpair'      { Set-BtPairing ([string]$req.id) $false }
      'runTask'       { $o = (& schtasks.exe /Run /TN ([string]$req.task)) 2>&1 | Out-String; @{ ok = ($LASTEXITCODE -eq 0); detail = $o.Trim() } }
      'queryTask'     { (& schtasks.exe /Query /TN ([string]$req.task)) 2>&1 | Out-Null; @{ ok = ($LASTEXITCODE -eq 0) } }
      'setBrightness' { try { Set-Brightness ([int]$req.level) } catch { Unavailable "Brightness could not be set: $($_.Exception.Message)" } }
      default         { throw "unknown command $($req.cmd)" }
    }
    $resp = @{ id = $id; ok = $true; data = $data }
  } catch {
    $resp = @{ id = $id; ok = $false; error = "$($_.Exception.Message)" }
  }
  [Console]::Out.WriteLine(($resp | ConvertTo-Json -Depth 8 -Compress))
  [Console]::Out.Flush()
}
