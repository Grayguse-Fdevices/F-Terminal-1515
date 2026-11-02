// Builds src/renderer/public/maps/au-base.json (offline fallback basemap) from Natural Earth (public domain).
// Usage: node scripts/build-au-base.mjs <dir-with-natural-earth-geojson>
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
const load = (n) => JSON.parse(fs.readFileSync(path.join(dir, n + '.geojson'), 'utf8'));
const r3 = (c) => (typeof c[0] === 'number' ? [Math.round(c[0] * 1000) / 1000, Math.round(c[1] * 1000) / 1000] : c.map(r3));
const BBOX = [110, -45, 160, -8];
const inBox = (g) => {
  let hit = false;
  const walk = (c) => { if (typeof c[0] === 'number') { if (c[0] >= BBOX[0] && c[0] <= BBOX[2] && c[1] >= BBOX[1] && c[1] <= BBOX[3]) hit = true; } else c.forEach(walk); };
  walk(g.coordinates); return hit;
};
const land = load('ne_10m_land').features.filter((f) => inBox(f.geometry)).map((f) => ({ type: 'Feature', properties: {}, geometry: { ...f.geometry, coordinates: r3(f.geometry.coordinates) } }));
const states = load('ne_10m_admin_1_states_provinces').features.filter((f) => f.properties.adm0_a3 === 'AUS')
  .map((f) => ({ type: 'Feature', properties: { name: f.properties.name }, geometry: { ...f.geometry, coordinates: r3(f.geometry.coordinates) } }));
const places = load('ne_10m_populated_places_simple').features.filter((f) => f.properties.adm0_a3 === 'AUS')
  .map((f) => ({ type: 'Feature', properties: { name: f.properties.name, rank: f.properties.scalerank }, geometry: { type: 'Point', coordinates: r3(f.geometry.coordinates) } }));
const out = { land: { type: 'FeatureCollection', features: land }, states: { type: 'FeatureCollection', features: states }, places: { type: 'FeatureCollection', features: places } };
fs.writeFileSync('src/renderer/public/maps/au-base.json', JSON.stringify(out));
console.log('land', land.length, 'states', states.length, 'places', places.length, 'bytes', fs.statSync('src/renderer/public/maps/au-base.json').size);
