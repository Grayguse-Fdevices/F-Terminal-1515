// Copies shared map assets from the terminal (built-in Australia base map, glyphs, sprites) into public/.
import fs from 'node:fs';
const src = '../src/renderer/public';
for (const d of ['maps', 'map-assets']) fs.cpSync(`${src}/${d}`, `public/${d}`, { recursive: true });
console.log('mobile assets copied');
