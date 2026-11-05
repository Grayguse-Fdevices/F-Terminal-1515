/**
 * Platform layer for the phone apps. On Android (Capacitor) it uses the native GrayGuse plugins:
 *  - GgLink:   TLS WebSocket pinned to the terminal certificate from the pairing code
 *  - GgDji:    DJI Mobile SDK v5 (aircraft link, virtual stick, camera, video surface under the WebView)
 *  - GgDevice: keep-awake, landscape, lock screen + exit for ZEROISE
 * plus Capacitor Preferences / Filesystem / Barcode Scanner. In a desktop browser ("PREVIEW") the same API runs
 * on browser storage and an unpinned WebSocket, and DJI is unavailable – the UI says so.
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface LinkSocket { send(text: string): void; close(): void }
export interface DjiTelemetry {
  lat: number | null; lon: number | null; altM: number | null; hSpeedMs: number | null; vSpeedMs: number | null; headingDeg: number | null;
  pitchDeg: number | null; rollDeg: number | null; batteryPct: number | null; gpsSats: number | null; mode: string | null; flying: boolean | null;
  homeDistM: number | null; linkQuality: number | null; flightTimeLeftS: number | null;
}
export interface DjiPlugin {
  init(): Promise<{ registered: boolean; detail: string }>;
  status(): Promise<{ connected: boolean; model: string | null; irCamera: boolean; detail: string }>;
  showVideo(o: { visible: boolean; source: 'visible' | 'ir' }): Promise<void>;
  virtualStick(o: { enable: boolean }): Promise<{ ok: boolean; detail: string }>;
  stick(o: { pitch: number; roll: number; yaw: number; throttle: number }): Promise<void>;
  gimbal(o: { tilt: number; pan: number }): Promise<void>;
  command(o: { cmd: 'takeoff' | 'land' | 'rth' | 'hold' | 'photo' | 'record-start' | 'record-stop' | 'drop' }): Promise<{ ok: boolean; detail: string }>;
  frame(o: { maxWidth: number }): Promise<{ jpeg: string | null; source: 'visible' | 'ir' }>;
  addListener(ev: 'telemetry', cb: (t: DjiTelemetry) => void): Promise<PluginListenerHandle>;
  addListener(ev: 'connection', cb: (s: { connected: boolean; model: string | null }) => void): Promise<PluginListenerHandle>;
}
interface GgLinkNative {
  open(o: { url: string; fingerprint: string }): Promise<{ id: string }>;
  send(o: { id: string; text: string }): Promise<void>;
  close(o: { id: string }): Promise<void>;
  addListener(ev: 'message', cb: (m: { id: string; text: string }) => void): Promise<PluginListenerHandle>;
  addListener(ev: 'closed', cb: (m: { id: string; code: number; reason: string }) => void): Promise<PluginListenerHandle>;
}
interface GgDeviceNative {
  keepAwake(o: { on: boolean }): Promise<void>;
  lockAndExit(): Promise<{ locked: boolean; detail: string }>;
  requestLockPermission(): Promise<void>;
  battery(): Promise<{ percent: number; charging: boolean }>;
}

export const isNative = Capacitor.isNativePlatform();
const GgLink = registerPlugin<GgLinkNative>('GgLink');
const GgDevice = registerPlugin<GgDeviceNative>('GgDevice');
export const dji: DjiPlugin | null = isNative ? registerPlugin<DjiPlugin>('GgDji') : null;

// ---------------------------------------------------------------- storage
export const storage = {
  async get(k: string): Promise<string | null> {
    if (isNative) { const { Preferences } = await import('@capacitor/preferences'); return (await Preferences.get({ key: k })).value; }
    try { return localStorage.getItem(`gg:${k}`); } catch { return null; }
  },
  async set(k: string, v: string) {
    if (isNative) { const { Preferences } = await import('@capacitor/preferences'); await Preferences.set({ key: k, value: v }); return; }
    try { localStorage.setItem(`gg:${k}`, v); } catch { /* preview without storage */ }
  },
  async remove(k: string) {
    if (isNative) { const { Preferences } = await import('@capacitor/preferences'); await Preferences.remove({ key: k }); return; }
    try { localStorage.removeItem(`gg:${k}`); } catch { /* ignore */ }
  },
  async clear() {
    if (isNative) { const { Preferences } = await import('@capacitor/preferences'); await Preferences.clear(); return; }
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('gg:')) localStorage.removeItem(k); } catch { /* ignore */ }
  },
  async getJson<T>(k: string, fallback: T): Promise<T> { try { const v = await this.get(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } },
  async setJson(k: string, v: unknown) { await this.set(k, JSON.stringify(v)); },
};

// ---------------------------------------------------------------- files (app data; exports to Documents/GrayGuse)
export const files = {
  async write(path: string, data: string, base64 = false) {
    if (isNative) {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
      await Filesystem.writeFile({ path, data, directory: Directory.Data, recursive: true, ...(base64 ? {} : { encoding: Encoding.UTF8 }) });
      return;
    }
    await storage.set(`file:${path}`, data);
  },
  async read(path: string): Promise<string | null> {
    if (isNative) {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
      try { return String((await Filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 })).data); } catch { return null; }
    }
    return storage.get(`file:${path}`);
  },
  async list(dir: string): Promise<Array<{ name: string; mtime: number }>> {
    if (isNative) {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      try { return (await Filesystem.readdir({ path: dir, directory: Directory.Data })).files.map((f) => ({ name: f.name, mtime: Number(f.mtime) || 0 })); } catch { return []; }
    }
    const idx = await storage.getJson<Record<string, number>>(`dir:${dir}`, {});
    return Object.entries(idx).map(([name, mtime]) => ({ name, mtime }));
  },
  /** Write and remember the modification time (used by medical sync). */
  async writeIndexed(dir: string, name: string, data: string, mtime: number) {
    await this.write(`${dir}/${name}`, data);
    if (!isNative) { const idx = await storage.getJson<Record<string, number>>(`dir:${dir}`, {}); idx[name] = mtime; await storage.setJson(`dir:${dir}`, idx); }
    else await storage.set(`mtime:${dir}/${name}`, String(mtime));
  },
  async mtime(dir: string, name: string, listed: number): Promise<number> {
    if (!isNative) return listed;
    return Number(await storage.get(`mtime:${dir}/${name}`)) || listed;
  },
  /** Exports the user can see in the phone's Files app (Documents/GrayGuse). */
  async exportFile(name: string, base64: string) {
    if (isNative) {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      await Filesystem.writeFile({ path: `GrayGuse/${name}`, data: base64, directory: Directory.Documents, recursive: true });
      return `Documents/GrayGuse/${name}`;
    }
    const a = document.createElement('a'); a.href = `data:application/octet-stream;base64,${base64}`; a.download = name; a.click();
    return name;
  },
  async wipeAll() {
    if (isNative) {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      for (const d of ['medical', 'office', 'images', 'state']) { try { await Filesystem.rmdir({ path: d, directory: Directory.Data, recursive: true }); } catch { /* absent */ } }
    }
  },
};

// ---------------------------------------------------------------- terminal link
const linkHandlers = new Map<string, { onMessage: (t: string) => void; onClose: (code: number, reason: string) => void }>();
let linkListeners: Promise<unknown> | null = null;
export async function openLink(host: string, port: number, fp: string, onMessage: (text: string) => void, onClose: (code: number, reason: string) => void): Promise<LinkSocket> {
  const url = `wss://${host}:${port}/`;
  if (isNative) {
    linkListeners ??= Promise.all([
      GgLink.addListener('message', (m) => linkHandlers.get(m.id)?.onMessage(m.text)),
      GgLink.addListener('closed', (m) => { linkHandlers.get(m.id)?.onClose(m.code, m.reason); linkHandlers.delete(m.id); }),
    ]);
    await linkListeners;
    const { id } = await GgLink.open({ url, fingerprint: fp });
    linkHandlers.set(id, { onMessage, onClose });
    return { send: (text) => void GgLink.send({ id, text }), close: () => void GgLink.close({ id }) };
  }
  // PREVIEW (desktop browser): the browser checks the certificate itself; pinning needs the Android app.
  const ws = new WebSocket(url);
  await new Promise<void>((resolve, reject) => { ws.onopen = () => resolve(); ws.onerror = () => reject(new Error('CANNOT REACH TERMINAL')); });
  ws.onmessage = (e) => onMessage(String(e.data));
  ws.onclose = (e) => onClose(e.code, e.reason);
  return { send: (t) => ws.send(t), close: () => ws.close() };
}

// ---------------------------------------------------------------- QR scanning
export async function scanQr(): Promise<string | null> {
  if (isNative) {
    const { CapacitorBarcodeScanner, CapacitorBarcodeScannerTypeHint } = await import('@capacitor/barcode-scanner');
    try { return (await CapacitorBarcodeScanner.scanBarcode({ hint: CapacitorBarcodeScannerTypeHint.QR_CODE })).ScanResult || null; } catch { return null; }
  }
  return window.prompt('PREVIEW: paste the pairing code text shown under the QR on the terminal') || null;
}

// ---------------------------------------------------------------- device
export const device = {
  keepAwake: (on: boolean) => (isNative ? GgDevice.keepAwake({ on }) : Promise.resolve()),
  async lockAndExit() { if (isNative) return GgDevice.lockAndExit(); return { locked: false, detail: 'PREVIEW – PHONE NOT LOCKED' }; },
  /** One-time Android prompt so ZEROISE can also lock the phone. */
  requestLockPermission: () => (isNative ? GgDevice.requestLockPermission() : Promise.resolve()),
  async battery(): Promise<{ percent: number; charging: boolean } | null> {
    if (isNative) { try { return await GgDevice.battery(); } catch { return null; } }
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> };
    try { const b = await nav.getBattery?.(); return b ? { percent: Math.round(b.level * 100), charging: b.charging } : null; } catch { return null; }
  },
};

export const uid = () => (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);
