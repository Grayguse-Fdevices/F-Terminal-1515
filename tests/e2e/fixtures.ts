/** Test fixtures generated in code (no binary files in the repo). */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}
/** RGB PNG filled by fn(x,y) → [r,g,b]. */
export function png(w: number, h: number, fn: (x: number, y: number) => [number, number, number]): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) { const [r, g, b] = fn(x, y); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Minimal one-page PDF containing `text`. */
export function pdf(text: string): Buffer {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
  ];
  const stream = `BT /F1 24 Tf 72 760 Td (${text}) Tj ET`;
  objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let out = '%PDF-1.4\n';
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** Flat terrain pack (terrarium) at zoom 0–2 with the given elevation. */
export function terrain(pcDir: string, elevM: number) {
  const dir = path.join(pcDir, 'NAV', 'elevation', 'terrarium');
  const v = elevM + 32768;
  const tile = png(256, 256, () => [Math.floor(v / 256), Math.floor(v % 256), 0]);
  for (let z = 0; z <= 2; z++) for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) {
    fs.mkdirSync(path.join(dir, String(z), String(x)), { recursive: true });
    fs.writeFileSync(path.join(dir, String(z), String(x), `${y}.png`), tile);
  }
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ maxzoom: 2, encoding: 'terrarium' }));
}

/** Fake llama-server: /health + OpenAI-compatible streaming chat (with a Qwen-style think block). */
export function fakeLlm(aiDir: string) {
  fs.mkdirSync(path.join(aiDir, 'runtime'), { recursive: true });
  fs.mkdirSync(path.join(aiDir, 'models'), { recursive: true });
  fs.writeFileSync(path.join(aiDir, 'models', 'qwen3-8b-q4_k_m.gguf'), 'not a real model');
  const exe = path.join(aiDir, 'runtime', 'llama-server');
  fs.writeFileSync(exe, `#!/usr/bin/env node
const http = require('http');
const port = Number(process.argv[process.argv.indexOf('--port') + 1]);
http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200); return res.end('{"status":"ok"}'); }
  if (req.url === '/v1/chat/completions') {
    let body = ''; req.on('data', (d) => body += d); req.on('end', () => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const parts = ['<think>checking</think>', 'Apply ', 'direct ', 'pressure.'];
      let i = 0;
      const t = setInterval(() => {
        if (i < parts.length) res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: parts[i++] } }] }) + '\\n\\n');
        else { res.write('data: [DONE]\\n\\n'); res.end(); clearInterval(t); }
      }, 50);
    });
    return;
  }
  res.writeHead(404); res.end();
}).listen(port, '127.0.0.1');
`);
  fs.chmodSync(exe, 0o755);
}
