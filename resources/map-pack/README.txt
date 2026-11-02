GRAYGUSE OFFLINE MAPS
=====================
Run BUILD-MAP-PACK.cmd once while connected to the internet. It creates:
  NAV\maps\NSW-QLD.pmtiles          vector street/terrain map, both states in full, zoom 0-15 (several GB)
  NAV\elevation\terrarium\...       terrain elevation tiles, zoom 0-12 (several GB, ~65,000 files)
Options (run from PowerShell):  .\BUILD-MAP-PACK.ps1 -MapMaxZoom 14 -TerrainMaxZoom 11   (smaller)
                                .\BUILD-MAP-PACK.ps1 -SkipTerrain                          (map only)
Any other Protomaps-schema .pmtiles file placed in NAV\maps is also used (largest file first).
Map data (c) OpenStreetMap contributors, ODbL. Terrain: AWS Terrain Tiles / Mapzen.
