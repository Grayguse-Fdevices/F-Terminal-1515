# GrayGuse Windows Test Environment - USB GPS reader. Finds the GPS receiver's COM port and prints its NMEA lines.
# Never opens the AIOC radio cable (USB VID 1209). Output: "#PORT COMx", NMEA lines, or "#NOGPS" when none is found.
$ErrorActionPreference = 'SilentlyContinue'
while ($true) {
  $dev = Get-CimInstance Win32_PnPEntity | Where-Object {
    $_.Name -match '\((COM\d+)\)' -and $_.PNPDeviceID -notmatch 'VID_1209' -and ($_.PNPDeviceID -match 'VID_1546' -or $_.Name -match 'u-blox|GNSS|GPS')
  } | Select-Object -First 1
  if (-not $dev) { [Console]::Out.WriteLine('#NOGPS'); [Console]::Out.Flush(); Start-Sleep -Seconds 5; continue }
  $com = ([regex]::Match($dev.Name, 'COM\d+')).Value
  $sp = New-Object System.IO.Ports.SerialPort $com, 9600, 'None', 8, 'One'
  $sp.ReadTimeout = 5000; $sp.NewLine = "`n"
  try {
    $sp.Open(); [Console]::Out.WriteLine("#PORT $com"); [Console]::Out.Flush()
    while ($sp.IsOpen) {
      try { $l = $sp.ReadLine(); [Console]::Out.WriteLine($l.Trim()); [Console]::Out.Flush() } catch [System.TimeoutException] { }
    }
  } catch { } finally { try { $sp.Close() } catch { } }
  [Console]::Out.WriteLine('#NOGPS'); [Console]::Out.Flush(); Start-Sleep -Seconds 3
}
