/** GrayGuse Imagery Downloader – standalone Electron app around the shared download engine. */
import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, net, powerSaveBlocker, shell } from 'electron';
import { runDownload, type AreasDoc, type Progress } from '../main/imagery/downloader';

let win: BrowserWindow | null = null;
let ctl: AbortController | null = null;
let blocker: number | null = null;
let logStream: fs.WriteStream | null = null;

const res = (n: string) => (app.isPackaged ? path.join(process.resourcesPath, n) : path.join(__dirname, '..', '..', 'tools', 'nsw-imagery', n));
const doc = (): AreasDoc => JSON.parse(fs.readFileSync(res('nsw-areas.json'), 'utf8'));

function defaultFolder(): string {
  if (process.platform === 'win32') {
    if (process.env.GG_IMAGERY_FOLDER) return process.env.GG_IMAGERY_FOLDER;
    for (const L of 'DEFGHIJ') { try { fs.accessSync(`${L}:\\`); return `${L}:\\GRAYGUSE MAPS\\nsw-imagery`; } catch { /* none */ } }
    return 'C:\\GRAYGUSE PC\\NAV\\imagery\\nsw';
  }
  return process.env.GG_IMAGERY_FOLDER ?? path.join(app.getPath('home'), 'GRAYGUSE PC', 'NAV', 'imagery', 'nsw');
}

async function freeBytes(p: string): Promise<number | null> {
  let d = path.resolve(p);
  for (;;) {
    try { const s = await fs.promises.statfs(d); return s.bavail * s.bsize; } catch { /* go up */ }
    const up = path.dirname(d);
    if (up === d) return null;
    d = up;
  }
}

// Own identity: the downloader must never share GrayGuse's profile folder or its "one copy only" lock,
// so both programs can run at the same time.
app.setName('GrayGuse Imagery Downloader');
app.setPath('userData', path.join(app.getPath('appData'), 'GrayGuse Imagery Downloader'));
if (!app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1100, height: 820, minWidth: 900, minHeight: 680, backgroundColor: '#000000', title: 'GrayGuse Imagery Downloader',
    icon: res('icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.setMenu(null);
  void win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('close', (e) => {
    if (ctl && !ctl.signal.aborted && win) {
      const c = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Stop and close', 'Keep downloading'], defaultId: 1, message: 'A download is running. Stop it and close? It resumes next time.' });
      if (c === 1) e.preventDefault(); else ctl.abort();
    }
  });

  const d = doc();
  ipcMain.handle('info', async () => ({
    folder: defaultFolder(),
    areas: d.areas.map((a) => ({ name: a.name, detail: a.detail, tiles: a.tiles })),
    attribution: d.attribution, licence: d.licence, source: d.source,
  }));
  ipcMain.handle('free', (_e, p: string) => freeBytes(String(p)));
  ipcMain.handle('choose', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Folder for the NSW imagery pack', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : path.join(r.filePaths[0], 'nsw-imagery');
  });
  ipcMain.handle('open', (_e, p: string) => shell.openPath(String(p)));
  ipcMain.handle('stop', () => { ctl?.abort(); });
  ipcMain.handle('start', async (_e, o: { folder: string; areas: Array<'REGION' | 'BASE'>; test: boolean; update: boolean }) => {
    if (ctl && !ctl.signal.aborted) return;
    ctl = new AbortController();
    await fs.promises.mkdir(o.folder, { recursive: true });
    logStream = fs.createWriteStream(path.join(o.folder, 'download.log'), { flags: 'a' });
    const log = (m: string) => { logStream?.write(`${new Date().toISOString()} ${m}\n`); win?.webContents.send('log', m); };
    log(`start ${o.test ? 'TEST' : o.areas.join('+')}${o.update ? ' (update)' : ''} → ${o.folder}`);
    blocker = powerSaveBlocker.start('prevent-app-suspension');
    const send = (p: Progress) => win?.webContents.send('progress', p);
    try {
      await runDownload({
        outDir: o.folder, doc: d, areas: o.areas, test: o.test, updateOlderThanDays: o.update ? 180 : undefined,
        fetchFn: (url, init) => net.fetch(url, init), signal: ctl.signal, onProgress: send, log,
        serviceUrl: process.env.GG_IMAGERY_SERVICE || undefined, // test override only
      });
    } catch (e) {
      log(`ERROR ${String(e)}`);
      send({ phase: 'error', total: 0, processed: 0, downloaded: 0, skipped: 0, missing: 0, failed: 0, bytes: 0, rate: 0, parallel: 0, delayMs: 0, mode: 'FAST', etaSec: null, z: null, message: String((e as Error).message ?? e) });
    } finally {
      if (blocker !== null) powerSaveBlocker.stop(blocker);
      blocker = null;
      ctl = null;
      logStream?.end(); logStream = null;
    }
  });
});
app.on('window-all-closed', () => app.quit());
