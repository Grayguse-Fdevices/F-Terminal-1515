// Renders build/icon.svg to PNGs (Chromium) and packs them into build/icon.ico (PNG-compressed ICO entries).
import fs from 'node:fs';
import { chromium } from 'playwright';
const svg = fs.readFileSync('build/icon.svg', 'utf8');
const sizes = [16, 24, 32, 48, 64, 128, 256];
const b = await chromium.launch({ executablePath: process.env.GG_CHROME || undefined });
const p = await b.newPage();
const pngs = [];
for (const s of sizes) {
  await p.setViewportSize({ width: s, height: s });
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${s}" height="${s}" `)}</body></html>`);
  pngs.push(await p.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } }));
}
await b.close();
fs.writeFileSync('build/icon.png', pngs[pngs.length - 1]);
fs.copyFileSync('build/icon.png', 'resources/icon.png');
const header = Buffer.alloc(6); header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
const dir = Buffer.alloc(16 * sizes.length);
let offset = 6 + dir.length;
sizes.forEach((s, i) => {
  const e = i * 16;
  dir.writeUInt8(s >= 256 ? 0 : s, e); dir.writeUInt8(s >= 256 ? 0 : s, e + 1);
  dir.writeUInt8(0, e + 2); dir.writeUInt8(0, e + 3);
  dir.writeUInt16LE(1, e + 4); dir.writeUInt16LE(32, e + 6);
  dir.writeUInt32LE(pngs[i].length, e + 8); dir.writeUInt32LE(offset, e + 12);
  offset += pngs[i].length;
});
fs.writeFileSync('build/icon.ico', Buffer.concat([header, dir, ...pngs]));
console.log('icon.ico', fs.statSync('build/icon.ico').size);
