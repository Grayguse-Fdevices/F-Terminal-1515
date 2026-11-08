/** Parsers for the Linux tools GrayGuse 1.1 uses (nmcli terse output, wpctl, brightnessctl, bluetoothctl, lsblk, rfkill). */
import type { BtDevice, IpInfo, WlanInterface, WlanNetwork } from './net';

/** Split one `nmcli -t` line: fields separated by ':', with '\:' and '\\' escaped. */
export function nmFields(line: string): string[] {
  const out: string[] = []; let cur = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '\\' && i + 1 < line.length) { cur += line[++i]; continue; }
    if (c === ':') { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  out.push(cur);
  return out;
}

export interface NmDevice { device: string; type: string; state: string; connection: string }
/** `nmcli -t -f DEVICE,TYPE,STATE,CONNECTION device` */
export const parseNmDevices = (text: string): NmDevice[] => text.split('\n').filter(Boolean).map((l) => {
  const [device = '', type = '', state = '', connection = ''] = nmFields(l);
  return { device, type, state, connection };
});

/** `nmcli -t -f IN-USE,SSID,SECURITY,SIGNAL,CHAN,BSSID device wifi list` – one entry per SSID (strongest BSSID). */
export function parseNmWifiList(text: string): Array<WlanNetwork & { inUse: boolean }> {
  const by = new Map<string, WlanNetwork & { inUse: boolean }>();
  for (const l of text.split('\n').filter(Boolean)) {
    const [inUse = '', ssid = '', security = '', signal = '', chan = ''] = nmFields(l);
    if (!ssid.trim()) continue; // hidden networks
    const sig = Number(signal);
    const cur = by.get(ssid);
    const auth = !security || security === '--' ? 'Open' : /SAE|WPA3/.test(security) ? 'WPA3-Personal' : /802\.1X|EAP/.test(security) ? 'WPA2-Enterprise' : 'WPA2-Personal';
    const e = { ssid, authentication: auth, encryption: security || 'None', signal: Number.isFinite(sig) ? sig : null, channel: chan, radioType: '', bssids: (cur?.bssids ?? 0) + 1, inUse: inUse === '*' || !!cur?.inUse };
    if (!cur || (e.signal ?? 0) > (cur.signal ?? 0)) by.set(ssid, e); else cur.bssids = e.bssids;
  }
  return [...by.values()].sort((a, b) => (b.signal ?? 0) - (a.signal ?? 0));
}

/** `nmcli -t -f NAME,TYPE connection show` → saved WLAN profiles. */
export const parseNmWifiProfiles = (text: string): string[] =>
  text.split('\n').filter(Boolean).map(nmFields).filter((f) => f[1] === '802-11-wireless').map((f) => f[0]);

/** `nmcli -t device show <dev>` → key/value map (IP4.ADDRESS[1] etc.). */
export function parseNmShow(text: string): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const l of text.split('\n')) {
    const i = l.indexOf(':'); if (i < 0) continue;
    const k = l.slice(0, i).replace(/\[\d+\]$/, ''), v = l.slice(i + 1).trim();
    if (!v || v === '--') continue;
    m.set(k, [...(m.get(k) ?? []), v]);
  }
  return m;
}
export function nmIpInfo(m: Map<string, string[]>): IpInfo {
  return { ipv4: m.get('IP4.ADDRESS') ?? [], ipv6: m.get('IP6.ADDRESS') ?? [], gateway: [...(m.get('IP4.GATEWAY') ?? []), ...(m.get('IP6.GATEWAY') ?? [])], dns: [...(m.get('IP4.DNS') ?? []), ...(m.get('IP6.DNS') ?? [])] };
}

/** Builds the WLAN interface record from `nmcli device show` + the in-use wifi list entry. */
export function nmWlanInterface(dev: string, show: Map<string, string[]>, active: (WlanNetwork & { inUse: boolean }) | undefined): WlanInterface {
  const g = (k: string) => show.get(k)?.[0] ?? '';
  const state = g('GENERAL.STATE').replace(/^\d+\s*\(|\)$/g, '');
  return {
    name: dev, description: g('GENERAL.VENDOR') || 'WLAN', mac: g('GENERAL.HWADDR'), state: state || 'unknown', ssid: active?.ssid ?? '', bssid: '',
    networkType: 'Infrastructure', radioType: '', authentication: active?.authentication ?? '', cipher: active?.encryption ?? '', connectionMode: 'Auto',
    channel: active?.channel ?? '', rxMbps: '', txMbps: '', signal: active?.signal ?? null, profile: g('GENERAL.CONNECTION'),
  };
}

/** `wpctl get-volume @DEFAULT_AUDIO_SINK@` → "Volume: 0.45 [MUTED]" */
export function parseWpctlVolume(text: string): { level: number; muted: boolean } | null {
  const m = /Volume:\s*([\d.]+)/.exec(text);
  return m ? { level: Math.round(Math.min(1.5, Number(m[1])) * 100), muted: /MUTED/.test(text) } : null;
}

/** `brightnessctl -m` → "intel_backlight,backlight,600,50%,1200" */
export function parseBrightnessctl(text: string): { level: number } | null {
  const f = text.trim().split('\n')[0]?.split(',') ?? [];
  const pct = /(\d+)%/.exec(f[3] ?? '');
  return pct ? { level: Number(pct[1]) } : null;
}

/** `bluetoothctl devices [Paired]` → "Device AA:BB:CC:DD:EE:FF Name" */
export function parseBtctlDevices(text: string, paired: boolean): BtDevice[] {
  return text.split('\n').map((l) => /^Device\s+([0-9A-F:]{17})\s+(.*)$/i.exec(l.trim())).filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ id: m[1], name: m[2] || m[1], kind: 'classic' as const, paired, canPair: !paired }));
}

/** `rfkill -J -o TYPE,SOFT,HARD` */
export function parseRfkill(json: string): Array<{ type: string; soft: boolean; hard: boolean }> {
  try {
    const o = JSON.parse(json) as Record<string, Array<{ type: string; soft: string; hard: string }>>;
    const list = Object.values(o)[0] ?? [];
    return list.map((d) => ({ type: d.type, soft: d.soft === 'blocked', hard: d.hard === 'blocked' }));
  } catch { return []; }
}

export interface BlockDev { path: string; label: string; fstype: string; mountpoint: string | null; removable: boolean; size: string; uuid: string }
/** `lsblk -J -o PATH,LABEL,FSTYPE,MOUNTPOINT,RM,TRAN,TYPE,SIZE,UUID` → mountable partitions on removable media (USB, SD). */
export function parseLsblkRemovable(json: string): BlockDev[] {
  const out: BlockDev[] = [];
  const walk = (devs: Array<Record<string, unknown>>, parentRemovable: boolean) => {
    for (const d of devs) {
      const removable = parentRemovable || d.rm === true || d.rm === '1' || d.tran === 'usb' || /^\/dev\/mmcblk[1-9]/.test(String(d.path ?? ''));
      if (removable && d.fstype && d.fstype !== 'crypto_LUKS' && d.fstype !== 'swap' && (d.type === 'part' || d.type === 'disk')) {
        out.push({ path: String(d.path), label: String(d.label ?? ''), fstype: String(d.fstype), mountpoint: (d.mountpoint as string | null) ?? null, removable: true, size: String(d.size ?? ''), uuid: String(d.uuid ?? '') });
      }
      if (Array.isArray(d.children)) walk(d.children as Array<Record<string, unknown>>, removable);
    }
  };
  try { walk(((JSON.parse(json) as { blockdevices?: Array<Record<string, unknown>> }).blockdevices) ?? [], false); } catch { /* none */ }
  return out;
}
