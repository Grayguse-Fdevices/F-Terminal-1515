// Builds the standalone GrayGuse Imagery Downloader into dist/downloader.
import { build } from 'esbuild';
import fs from 'node:fs';
const out = 'dist/downloader';
fs.mkdirSync(out, { recursive: true });
const common = { bundle: true, platform: 'node', target: 'node22', external: ['electron'], format: 'cjs', logLevel: 'warning' };
await build({ ...common, entryPoints: ['src/downloader/main.ts'], outfile: `${out}/main.js` });
await build({ ...common, entryPoints: ['src/downloader/preload.ts'], outfile: `${out}/preload.js` });
for (const f of ['index.html', 'ui.js']) fs.copyFileSync(`src/downloader/${f}`, `${out}/${f}`);
for (const f of ['NaturalMono-Regular.ttf', 'NaturalMono-Bold.ttf']) fs.copyFileSync(`resources/fonts/${f}`, `${out}/${f}`);
console.log('downloader built');
