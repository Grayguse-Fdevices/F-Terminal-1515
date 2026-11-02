# GrayGuse map-pack builder (run once while online; re-run to resume or update).
#  1. Vector map: extracts NSW + QLD (both states in full; covers the 300 km coastal band) from the
#     latest Protomaps OpenStreetMap build into NSW-QLD.pmtiles using the go-pmtiles tool.
#  2. Terrain:    downloads Terrarium elevation tiles (AWS Terrain Tiles, public) for the same area into
#     ..\elevation\terrarium\{z}\{x}\{y}.png for hillshade and route elevations.
# Data: (c) OpenStreetMap contributors (ODbL), Protomaps; terrain: Mapzen/AWS Terrain Tiles (see their attribution).
param(
  [int]$MapMaxZoom = 15,      # 15 = full street-level detail (largest pack)
  [int]$TerrainMaxZoom = 12,  # 12 ≈ 30 m pixels; 11 ≈ 60 m (quarter of the downloads)
  [string]$BuildUrl = '',     # optional: a specific https://build.protomaps.com/YYYYMMDD.pmtiles
  [switch]$SkipMap,
  [switch]$SkipTerrain
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Bbox = @{ minLon = 137.9; minLat = -37.6; maxLon = 153.7; maxLat = -9.0 }   # NSW + QLD
$MapsDir = $PSScriptRoot
$ToolsDir = Join-Path $MapsDir 'tools'
$TerrainDir = Join-Path (Split-Path $MapsDir -Parent) 'elevation\terrarium'
New-Item -ItemType Directory -Force -Path $ToolsDir, $TerrainDir | Out-Null

function Get-PmtilesExe {
  $exe = Join-Path $ToolsDir 'pmtiles.exe'
  if (Test-Path $exe) { return $exe }
  Write-Host 'Downloading go-pmtiles (latest release from GitHub)...'
  $rel = Invoke-RestMethod -Uri 'https://api.github.com/repos/protomaps/go-pmtiles/releases/latest' -Headers @{ 'User-Agent' = 'GrayGuse' }
  $asset = $rel.assets | Where-Object { $_.name -match 'Windows_x86_64\.zip$' } | Select-Object -First 1
  if (-not $asset) { throw 'Could not find a Windows x86_64 go-pmtiles release. Download pmtiles.exe manually into NAV\maps\tools.' }
  $zip = Join-Path $ToolsDir $asset.name
  Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath $ToolsDir -Force
  Remove-Item $zip
  $found = Get-ChildItem -Path $ToolsDir -Recurse -Filter 'pmtiles.exe' | Select-Object -First 1
  if (-not $found) { throw 'pmtiles.exe not found in the downloaded archive.' }
  if ($found.FullName -ne $exe) { Move-Item $found.FullName $exe -Force }
  return $exe
}

function Get-BuildUrl {
  if ($BuildUrl) { return $BuildUrl }
  try {
    $builds = Invoke-RestMethod -Uri 'https://build-metadata.protomaps.dev/builds.json' -Headers @{ 'User-Agent' = 'GrayGuse' }
    $latest = $builds | Sort-Object { $_.key } | Select-Object -Last 1
    if ($latest.key) { return "https://build.protomaps.com/$($latest.key)" }
  } catch { Write-Warning "Automatic lookup of the latest Protomaps build failed: $($_.Exception.Message)" }
  Write-Host 'Open https://maps.protomaps.com/builds in a browser, copy the link of the newest .pmtiles build and paste it here.'
  return (Read-Host 'Build URL')
}

if (-not $SkipMap) {
  $exe = Get-PmtilesExe
  $url = Get-BuildUrl
  $out = Join-Path $MapsDir 'NSW-QLD.pmtiles'
  $tmp = "$out.partial"
  $bb = "$($Bbox.minLon),$($Bbox.minLat),$($Bbox.maxLon),$($Bbox.maxLat)"
  Write-Host "Extracting NSW + QLD (max zoom $MapMaxZoom) from $url"
  Write-Host 'This can take a long time and several GB. Leave this window open.'
  & $exe extract $url $tmp "--bbox=$bb" "--maxzoom=$MapMaxZoom"
  if ($LASTEXITCODE -ne 0) { throw "pmtiles extract failed (exit $LASTEXITCODE)" }
  Move-Item -Force $tmp $out
  Write-Host "Map pack ready: $out"
}

function Get-TileRange([int]$z) {
  $n = [math]::Pow(2, $z)
  $x0 = [math]::Floor(($Bbox.minLon + 180) / 360 * $n)
  $x1 = [math]::Floor(($Bbox.maxLon + 180) / 360 * $n)
  $toY = { param($lat) $r = $lat * [math]::PI / 180; [math]::Floor((1 - [math]::Log([math]::Tan($r) + 1 / [math]::Cos($r)) / [math]::PI) / 2 * $n) }
  $y0 = & $toY $Bbox.maxLat
  $y1 = & $toY $Bbox.minLat
  return @{ x0 = [int]$x0; x1 = [int]$x1; y0 = [int]$y0; y1 = [int]$y1 }
}

if (-not $SkipTerrain) {
  Add-Type -AssemblyName System.Net.Http
  $client = New-Object System.Net.Http.HttpClient
  $client.Timeout = [TimeSpan]::FromSeconds(60)
  $total = 0
  for ($z = 0; $z -le $TerrainMaxZoom; $z++) { $r = Get-TileRange $z; $total += ($r.x1 - $r.x0 + 1) * ($r.y1 - $r.y0 + 1) }
  Write-Host "Terrain: $total tiles up to zoom $TerrainMaxZoom (existing tiles are skipped)."
  $done = 0; $failed = 0
  for ($z = 0; $z -le $TerrainMaxZoom; $z++) {
    $r = Get-TileRange $z
    $batch = @()
    for ($x = $r.x0; $x -le $r.x1; $x++) {
      for ($y = $r.y0; $y -le $r.y1; $y++) {
        $file = Join-Path $TerrainDir "$z\$x\$y.png"
        if (Test-Path $file) { $done++; continue }
        $batch += @{ url = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/$z/$x/$y.png"; file = $file }
        if ($batch.Count -ge 24) {
          $tasks = $batch | ForEach-Object { @{ t = $client.GetByteArrayAsync($_.url); f = $_.file } }
          foreach ($t in $tasks) {
            try { $bytes = $t.t.GetAwaiter().GetResult(); New-Item -ItemType Directory -Force -Path (Split-Path $t.f) | Out-Null; [IO.File]::WriteAllBytes($t.f, $bytes) }
            catch { $failed++ }
            $done++
          }
          $batch = @()
          Write-Progress -Activity 'Terrain tiles' -Status "$done / $total" -PercentComplete ([math]::Min(100, $done * 100 / [math]::Max(1, $total)))
        }
      }
    }
    foreach ($b in $batch) {
      try { $bytes = $client.GetByteArrayAsync($b.url).GetAwaiter().GetResult(); New-Item -ItemType Directory -Force -Path (Split-Path $b.file) | Out-Null; [IO.File]::WriteAllBytes($b.file, $bytes) }
      catch { $failed++ }
      $done++
    }
  }
  Set-Content -Path (Join-Path $TerrainDir 'meta.json') -Value "{ `"maxzoom`": $TerrainMaxZoom, `"encoding`": `"terrarium`" }" -Encoding ASCII
  Write-Host "Terrain done. Failed tiles: $failed (re-run this script to retry them)."
}
Write-Host 'Finished. Restart GrayGuse to use the new map data.'
