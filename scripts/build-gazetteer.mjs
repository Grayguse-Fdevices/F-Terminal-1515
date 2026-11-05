// Builds the offline Australian gazetteer (GeoNames places with ≥ 1000 people, via all-the-cities, CC BY 4.0).
// Output: src/core/data/gazetteer-au.json = [[name, state, lat, lon, population], …]
import fs from 'node:fs';
import { createRequire } from 'node:module';
const cities = createRequire(import.meta.url)('all-the-cities');
const STATE = { '01': 'ACT', '02': 'NSW', '03': 'NT', '04': 'QLD', '05': 'SA', '06': 'TAS', '07': 'VIC', '08': 'WA' };
const rows = cities.filter((c) => c.country === 'AU')
  .map((c) => [c.name, STATE[c.adminCode] ?? '', +c.loc.coordinates[1].toFixed(5), +c.loc.coordinates[0].toFixed(5), c.population])
  .sort((a, b) => b[4] - a[4]);
fs.mkdirSync('src/core/data', { recursive: true });
fs.writeFileSync('src/core/data/gazetteer-au.json', JSON.stringify(rows));
console.log(`gazetteer: ${rows.length} places`);
