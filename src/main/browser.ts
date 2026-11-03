/**
 * Internet Browser back end. Tabs are <webview> guests in an in-memory partition (no history, cookies or
 * cache survive CLOSE BROWSER, sign-out or restart). Camera, microphone, location, notifications and every
 * other permission are denied; scripted pop-ups are blocked (link clicks that ask for a new tab open one);
 * only http/https may load; downloads go to GRAYGUSE PC/downloads. F3 (ComsKill strict mode) cuts it fully.
 */
import { app, session, type BrowserWindow, type Session, type WebContents } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { ComsKill } from './comsKill';
import type { BrowserDownload, BrowserEvent } from '../core/ipcContract';

export const BROWSER_PARTITION = 'gg-browser'; // no "persist:" prefix → memory only
const WEB = /^https?:\/\//i;

export type { BrowserDownload, BrowserEvent };

export function safeDownloadName(n: string): string {
  const s = String(n).replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 150);
  return s && !/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(s) ? s : 'download';
}
export function uniquePath(dir: string, name: string, exists: (p: string) => boolean = fs.existsSync): string {
  const ext = path.extname(name), base = name.slice(0, name.length - ext.length);
  let p = path.join(dir, name);
  for (let n = 2; exists(p); n++) p = path.join(dir, `${base} (${n})${ext}`);
  return p;
}

export class BrowserHost {
  private ses!: Session;
  private seq = 0;
  constructor(private o: { comsKill: ComsKill; downloadsDir: () => string; send: (e: BrowserEvent) => void; log: (m: string) => void }) {}

  install() {
    const ses = this.ses = session.fromPartition(BROWSER_PARTITION);
    this.o.comsKill.configure(ses, { strict: true, filter: (url) => !/^(https?|wss?|data|blob|about|chrome-error|devtools):/i.test(url) });
    ses.setPermissionRequestHandler((_wc, perm, cb) => { this.o.log(`browser: denied permission ${perm}`); cb(false); });
    ses.setPermissionCheckHandler(() => false);
    ses.setDevicePermissionHandler(() => false);
    ses.setDisplayMediaRequestHandler((_r, cb) => cb({}));
    ses.setSpellCheckerEnabled(false);
    // Do not advertise Electron / GrayGuse in the user agent.
    ses.setUserAgent(ses.getUserAgent().replace(/\s(Electron|grayguse|GrayGuse[\w-]*)\/\S+/gi, ''));
    ses.on('will-download', (_e, item) => {
      const dir = this.o.downloadsDir();
      try { fs.mkdirSync(dir, { recursive: true }); } catch { /* reported by the save failing */ }
      const file = uniquePath(dir, safeDownloadName(item.getFilename()));
      item.setSavePath(file);
      const id = ++this.seq;
      let last = 0;
      const emit = (state: BrowserDownload['state']) => this.o.send({ type: 'download', d: { id, name: path.basename(file), state, received: item.getReceivedBytes(), total: item.getTotalBytes(), path: file } });
      emit('progressing');
      item.on('updated', (_ev, st) => { const now = Date.now(); if (now - last > 400) { last = now; emit(st === 'interrupted' ? 'interrupted' : 'progressing'); } });
      item.once('done', (_ev, st) => { emit(st); this.o.log(`browser download ${st}: ${path.basename(file)}`); });
    });
    app.on('web-contents-created', (_e, wc) => { if (wc.getType() === 'webview') this.hookGuest(wc); });
    void this.clear();
  }

  /** Harden every <webview> before it is created; only our partition and web URLs are allowed. */
  attachGuard(win: BrowserWindow) {
    win.webContents.on('will-attach-webview', (e, wp, params) => {
      delete (wp as { preload?: string }).preload;
      Object.assign(wp, {
        nodeIntegration: false, nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true, webSecurity: true,
        allowRunningInsecureContent: false, spellcheck: false, partition: BROWSER_PARTITION, javascript: true, plugins: false,
      });
      const src = params.src || 'about:blank';
      if (params.partition !== BROWSER_PARTITION || !(WEB.test(src) || src === 'about:blank')) { this.o.log(`browser: blocked webview ${src}`); e.preventDefault(); }
    });
  }

  private hookGuest(wc: WebContents) {
    wc.setWindowOpenHandler(({ url, disposition }) => {
      this.o.log(`browser: window open (${disposition}) ${url.slice(0, 80)}`);
      if (WEB.test(url) && (disposition === 'foreground-tab' || disposition === 'background-tab')) this.o.send({ type: 'newtab', url });
      else this.o.send({ type: 'popup-blocked', url });
      return { action: 'deny' };
    });
    const guard = (e: Electron.Event, url: string) => { if (!WEB.test(url) && url !== 'about:blank') { e.preventDefault(); this.o.log(`browser: blocked navigation to ${url.slice(0, 80)}`); } };
    wc.on('will-navigate', guard);
    wc.on('will-redirect', guard);
    wc.on('will-frame-navigate', (e) => { if (!/^(https?:|about:|data:|blob:)/i.test(e.url)) e.preventDefault(); });
  }

  /** CLOSE BROWSER / sign-out: wipe everything the session holds. */
  async clear() {
    const s = this.ses; if (!s) return;
    try {
      await s.clearStorageData();
      await s.clearCache();
      await s.clearAuthCache();
      await s.clearHostResolverCache();
      await s.closeAllConnections();
    } catch (e) { this.o.log(`browser clear: ${String(e)}`); }
  }
}
