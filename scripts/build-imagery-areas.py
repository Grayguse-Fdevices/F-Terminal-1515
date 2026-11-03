"""Builds tools/nsw-imagery/nsw-areas.json: per-zoom tile row spans for the GrayGuse NSW imagery pack.
  BASE   = NSW mainland within 250 km of the east coast, zoom 0-15 (~4 m/px)
  REGION = 15 km S of Grafton -> QLD border, coast -> 15 km W of Coombell, zoom 16-19 (~0.25 m/px)
Both buffered by 1 km. Source outlines: Natural Earth 1:10m (public domain).
Usage: python3 build-imagery-areas.py <natural-earth-geojson-dir> <out.json>"""
import json, math, sys
from shapely.geometry import shape, box, mapping
from shapely.ops import unary_union, transform
from pyproj import Transformer

ne, out = sys.argv[1], sys.argv[2]
nsw = [f for f in json.load(open(f'{ne}/ne_10m_admin_1_states_provinces.geojson'))['features'] if f['properties'].get('name') == 'New South Wales'][0]
g = shape(nsw['geometry'])
main = max(g.geoms, key=lambda p: p.area) if g.geom_type == 'MultiPolygon' else g
land = unary_union([shape(f['geometry']) for f in json.load(open(f'{ne}/ne_10m_land.geojson'))['features'] if shape(f['geometry']).intersects(box(140, -38, 155, -27))])
alb = Transformer.from_crs(4326, 3577, always_xy=True).transform
ll = Transformer.from_crs(3577, 4326, always_xy=True).transform
merc = Transformer.from_crs(4326, 3857, always_xy=True).transform
mainA = transform(alb, main)
coast = mainA.boundary.intersection(transform(alb, land.boundary).buffer(3000))
base = mainA.intersection(coast.buffer(250_000)).buffer(1000)
grafton_lat, coombell_lat, coombell_lon = -29.6906, -29.015, 152.974
south = grafton_lat - 15 / 111.0
west = coombell_lon - 15 / (111.32 * math.cos(math.radians(abs(coombell_lat))))
region = transform(alb, main.intersection(box(west, south, 154.5, -27.9))).buffer(1000)
# Region includes the coastal strip: also add 1 km seaward so beaches/headlands are complete.
base_m = transform(merc, transform(ll, base))
region_m = transform(merc, transform(ll, region))
W = 20037508.342789244

def spans(poly, z):
    n = 2 ** z; size = 2 * W / n
    minx, miny, maxx, maxy = poly.bounds
    y0 = max(0, int((W - maxy) // size)); y1 = min(n - 1, int((W - miny) // size))
    rows = []; count = 0
    for y in range(y0, y1 + 1):
        top = W - y * size; strip = box(-W, top - size, W, top)
        part = poly.intersection(strip)
        if part.is_empty: continue
        geoms = part.geoms if hasattr(part, 'geoms') else [part]
        rng = []
        for p in geoms:
            if p.is_empty or p.geom_type not in ('Polygon', 'MultiPolygon'): continue
            bx0, _, bx1, _ = p.bounds
            a = max(0, int((bx0 + W) // size)); b = min(n - 1, int((bx1 + W) // size))
            rng.append([a, b])
        rng.sort(); merged = []
        for a, b in rng:
            if merged and a <= merged[-1][1] + 1: merged[-1][1] = max(merged[-1][1], b)
            else: merged.append([a, b])
        if merged:
            rows.append([y] + [v for r in merged for v in r]); count += sum(b - a + 1 for a, b in merged)
    return rows, count

areas = []
for name, poly, zs, mpp in [('REGION', region_m, range(16, 20), '0.25 m'), ('BASE', base_m, range(0, 16), '4 m')]:
    levels = []
    for z in zs:
        rows, c = spans(poly, z)
        levels.append({'z': z, 'tiles': c, 'rows': rows})
        print(f'{name} z{z}: {c:,} tiles', file=sys.stderr)
    areas.append({'name': name, 'detail': mpp, 'levels': levels, 'tiles': sum(l['tiles'] for l in levels)})
doc = {
    'pack': 'nsw-imagery', 'version': 1,
    'source': 'NSW Spatial Services – NSW Imagery basemap (SIX Maps)',
    'attribution': '© State of New South Wales (Spatial Services, Department of Customer Service NSW)',
    'licence': 'CC BY 4.0',
    'areas': areas,
    'coverage': {'base': mapping(transform(ll, base)), 'region': mapping(transform(ll, region))},
}
json.dump(doc, open(out, 'w'), separators=(',', ':'))
print('total', sum(a['tiles'] for a in areas), file=sys.stderr)
