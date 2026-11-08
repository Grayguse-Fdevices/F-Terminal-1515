/**
 * GRAYGUSE PC file-system service. Every path coming from the UI is resolved and checked against
 * the allowed roots (GRAYGUSE PC + removable drives). Writes/deletes are only allowed inside GRAYGUSE PC.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GGPC_FOLDERS, extOf, kindOf, type FsEntry, type FsRoot } from '../core/ggpc';

const MAX_TEXT = 8 * 1024 * 1024;
const MAX_BINARY = 512 * 1024 * 1024;

export class GgFs {
  root = '';

  /** Creates GRAYGUSE PC and its folders (idempotent). Falls back to Documents if the preferred root is not writable. */
  async init(log: (m: string) => void): Promise<string> {
    const preferred = process.env.GRAYGUSE_PC_DIR
      ?? (process.platform === 'win32' ? 'C:\\GRAYGUSE PC' : path.join(os.homedir(), 'GRAYGUSE PC'));
    const candidates = [preferred, path.join(os.homedir(), 'Documents', 'GRAYGUSE PC')];
    for (const c of candidates) {
      try {
        for (const f of GGPC_FOLDERS) await fsp.mkdir(path.join(c, ...f.split('/')), { recursive: true });
        this.root = path.resolve(c);
        if (c !== preferred) log(`GRAYGUSE PC: ${preferred} not writable, using ${c}`);
        return this.root;
      } catch (e) { log(`GRAYGUSE PC: cannot use ${c}: ${String(e)}`); }
    }
    throw new Error('No writable location for GRAYGUSE PC');
  }

  /** Drive-role names ("F: MAPS") for removable drives, set by the drive assignment. */
  labeler: ((p: string) => string | null) | null = null;

  roots(): FsRoot[] {
    const out = this.rawRoots();
    return this.labeler ? out.map((r) => (r.removable ? { ...r, label: this.labeler!(r.path) ?? r.label } : r)) : out;
  }

  private rawRoots(): FsRoot[] {
    const out: FsRoot[] = [{ id: 'pc', label: 'GRAYGUSE PC', path: this.root, removable: false }];
    for (const p of (process.env.GRAYGUSE_EXTRA_ROOTS ?? '').split(path.delimiter).filter(Boolean)) {
      out.push({ id: `x:${p}`, label: path.basename(p).toUpperCase() || p, path: path.resolve(p), removable: true });
    }
    if (process.platform === 'win32') {
      for (const L of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
        const p = `${L}:\\`;
        try { fs.accessSync(p); out.push({ id: L, label: `${L}: DRIVE`, path: p, removable: true }); } catch { /* not present */ }
      }
    } else {
      for (const base of ['/media', '/run/media']) {
        try {
          for (const user of fs.readdirSync(base)) {
            const ud = path.join(base, user);
            for (const vol of fs.readdirSync(ud)) out.push({ id: path.join(ud, vol), label: vol.toUpperCase(), path: path.join(ud, vol), removable: true });
          }
        } catch { /* none */ }
      }
    }
    return out;
  }

  /**
   * Removable media only. On Windows `winDrives` (from the helper's bus/drive-type query) decides which
   * letters are removable; if the query failed every non-system letter is offered.
   */
  removableRoots(winDrives?: { letter: string; label: string }[] | null): FsRoot[] {
    return this.rawRemovable(winDrives).sort((a, b) => {
      const la = /^[A-Z]: /.test(a.label), lb = /^[A-Z]: /.test(b.label);
      return la === lb ? a.label.localeCompare(b.label) : la ? -1 : 1;
    });
  }
  private rawRemovable(winDrives?: { letter: string; label: string }[] | null): FsRoot[] {
    const all = this.roots().filter((r) => r.removable);
    if (process.platform !== 'win32' || !winDrives) return all;
    const byLetter = new Map(winDrives.map((d) => [d.letter.toUpperCase(), d.label]));
    return all.filter((r) => r.id.startsWith('x:') || byLetter.has(r.id))
      .map((r) => (byLetter.get(r.id) ? { ...r, label: `${r.id}: ${byLetter.get(r.id)!.toUpperCase()}` } : r));
  }

  /** Resolve a UI-supplied path; throws unless it is inside an allowed root. */
  check(p: string, { write = false } = {}): string {
    if (typeof p !== 'string' || !p) throw new Error('Invalid path');
    const abs = path.resolve(p);
    const roots = write ? [this.root] : this.roots().map((r) => r.path);
    const ok = roots.some((r) => {
      const rr = path.resolve(r);
      const rel = path.relative(rr, abs);
      return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
    });
    if (!ok) throw new Error(write ? 'Writes are only allowed inside GRAYGUSE PC' : 'Location not permitted');
    return abs;
  }

  /** Path inside GRAYGUSE PC from a '/'-separated relative path. */
  pc(rel: string): string { return this.check(path.join(this.root, ...rel.split('/'))); }

  async list(dir: string): Promise<FsEntry[]> {
    const d = this.check(dir);
    const ents = await fsp.readdir(d, { withFileTypes: true });
    const out: FsEntry[] = [];
    for (const e of ents) {
      if (e.name.startsWith('.') || e.name.endsWith('.tmp')) continue;
      const full = path.join(d, e.name);
      try {
        const st = await fsp.stat(full);
        out.push({ name: e.name, path: full, kind: kindOf(e.name, st.isDirectory()), ext: extOf(e.name), size: st.size, mtime: st.mtimeMs });
      } catch { /* vanished / unreadable */ }
    }
    return out.sort((a, b) => (a.kind === 'dir') === (b.kind === 'dir') ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.kind === 'dir' ? -1 : 1);
  }

  async readText(p: string): Promise<string | null> {
    const f = this.check(p);
    try {
      const st = await fsp.stat(f);
      if (st.size > MAX_TEXT) throw new Error('File too large to open as text');
      return await fsp.readFile(f, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  async readBinary(p: string): Promise<Uint8Array> {
    const f = this.check(p);
    const st = await fsp.stat(f);
    if (st.size > MAX_BINARY) throw new Error('File too large');
    return new Uint8Array(await fsp.readFile(f));
  }

  async readRange(p: string, offset: number, length: number): Promise<Uint8Array> {
    const f = this.check(p);
    const fh = await fsp.open(f, 'r');
    try {
      const buf = Buffer.alloc(Math.max(0, Math.min(length, 64 * 1024 * 1024)));
      const { bytesRead } = await fh.read(buf, 0, buf.length, offset);
      return new Uint8Array(buf.subarray(0, bytesRead));
    } finally { await fh.close(); }
  }

  async writeText(p: string, text: string): Promise<void> { await this.atomicWrite(this.check(p, { write: true }), Buffer.from(String(text), 'utf8')); }
  async writeBinary(p: string, data: Uint8Array): Promise<void> { await this.atomicWrite(this.check(p, { write: true }), Buffer.from(data)); }

  private async atomicWrite(f: string, data: Buffer) {
    await fsp.mkdir(path.dirname(f), { recursive: true });
    const tmp = `${f}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, data);
    await fsp.rename(tmp, f);
  }

  async remove(p: string): Promise<void> {
    const f = this.check(p, { write: true });
    if (f === this.root) throw new Error('Refusing to delete GRAYGUSE PC');
    const st = await fsp.stat(f);
    if (st.isDirectory()) throw new Error('Folders cannot be deleted from GrayGuse');
    await fsp.unlink(f);
  }

  /** Copy a file into a GRAYGUSE PC folder without overwriting (adds " (2)" etc). Returns the new path. */
  async copyInto(src: string, destDir: string): Promise<string> {
    const s = this.check(src);
    const d = this.check(destDir, { write: true });
    await fsp.mkdir(d, { recursive: true });
    const ext = path.extname(s);
    const base = path.basename(s, ext);
    let target = path.join(d, base + ext);
    for (let n = 2; fs.existsSync(target); n++) target = path.join(d, `${base} (${n})${ext}`);
    await fsp.copyFile(s, target, fs.constants.COPYFILE_EXCL);
    return target;
  }

  /** Case-insensitive file-name search inside GRAYGUSE PC (max 300 hits). */
  async search(query: string, under?: string): Promise<FsEntry[]> {
    const q = String(query).toLowerCase().trim();
    if (!q) return [];
    const start = under ? this.check(under) : this.root;
    const hits: FsEntry[] = [];
    const walk = async (d: string, depth: number) => {
      if (depth > 8 || hits.length >= 300) return;
      let ents: fs.Dirent[];
      try { ents = await fsp.readdir(d, { withFileTypes: true }); } catch { return; }
      for (const e of ents) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) await walk(full, depth + 1);
        else if (e.name.toLowerCase().includes(q)) {
          try { const st = await fsp.stat(full); hits.push({ name: e.name, path: full, kind: kindOf(e.name, false), ext: extOf(e.name), size: st.size, mtime: st.mtimeMs }); } catch { /* skip */ }
        }
      }
    };
    await walk(start, 0);
    return hits;
  }
}
