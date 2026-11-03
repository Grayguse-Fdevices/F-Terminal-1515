/**
 * Custom schemes:
 *  ggapp://app/...   serves the bundled UI (gives the UI a proper origin so fetch/workers work offline)
 *  ggfile://f/<encoded absolute path>   streams local files (images, video with Range/seek, map tiles)
 *                    – every request is checked against the GRAYGUSE PC / removable-drive allow-list.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { protocol } from 'electron';
import type { GgFs } from './ggfs';

const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', avif: 'image/avif',
  woff2: 'font/woff2', ttf: 'font/ttf', wasm: 'application/wasm', pbf: 'application/x-protobuf', pdf: 'application/pdf',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', ogv: 'video/ogg',
  txt: 'text/plain; charset=utf-8', map: 'application/json',
};
const mime = (p: string) => MIME[path.extname(p).slice(1).toLowerCase()] ?? 'application/octet-stream';

export function registerSchemes() {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'ggapp', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
    { scheme: 'ggfile', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
    { scheme: 'ggtile', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
  ]);
}

export const fileUrl = (abs: string) => `ggfile://f/${encodeURIComponent(abs)}`;

// 1×1 transparent PNG returned where the imagery pack has no tile (street map shows through).
const EMPTY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

export function installProtocols(appDir: string, ggfs: GgFs, imageryDir: () => string = () => '') {
  // ggtile://nsw/{z}/{x}/{y} → <imagery pack>/tiles/z/x/y.jpg|png
  protocol.handle('ggtile', async (req) => {
    const m = /^\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})$/.exec(new URL(req.url).pathname);
    const dir = imageryDir();
    if (m && dir) {
      for (const ext of ['jpg', 'png']) {
        try {
          const data = await fs.promises.readFile(path.join(dir, 'tiles', m[1], m[2], `${m[3]}.${ext}`));
          return new Response(data, { headers: { 'content-type': ext === 'jpg' ? 'image/jpeg' : 'image/png', 'cache-control': 'max-age=3600' } });
        } catch { /* try next */ }
      }
    }
    return new Response(EMPTY_PNG, { headers: { 'content-type': 'image/png' } });
  });
  const root = path.resolve(appDir);
  protocol.handle('ggapp', async (req) => {
    const u = new URL(req.url);
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    const f = path.resolve(root, rel);
    if (f !== root && !f.startsWith(root + path.sep)) return new Response('Forbidden', { status: 403 });
    try {
      const data = await fs.promises.readFile(f);
      return new Response(data, { headers: { 'content-type': mime(f) } });
    } catch { return new Response('Not found', { status: 404 }); }
  });

  protocol.handle('ggfile', async (req) => {
    let f: string;
    try {
      const u = new URL(req.url);
      f = ggfs.check(decodeURIComponent(u.pathname.replace(/^\/+/, '')));
    } catch { return new Response('Forbidden', { status: 403 }); }
    let size: number;
    try {
      const st = await fs.promises.stat(f);
      if (!st.isFile()) return new Response('Not found', { status: 404 });
      size = st.size;
    } catch { return new Response('Not found', { status: 404 }); }
    const type = mime(f);
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
    if (range && (range[1] || range[2])) {
      let start = range[1] ? parseInt(range[1], 10) : size - parseInt(range[2], 10);
      let end = range[1] && range[2] ? parseInt(range[2], 10) : size - 1;
      start = Math.max(0, start); end = Math.min(size - 1, end);
      if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
      const body = Readable.toWeb(fs.createReadStream(f, { start, end })) as ReadableStream;
      return new Response(body, { status: 206, headers: { 'content-type': type, 'content-length': String(end - start + 1), 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes' } });
    }
    const body = Readable.toWeb(fs.createReadStream(f)) as ReadableStream;
    return new Response(body, { status: 200, headers: { 'content-type': type, 'content-length': String(size), 'accept-ranges': 'bytes' } });
  });
}
