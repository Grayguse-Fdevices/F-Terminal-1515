/** Parsers for Windows `netsh wlan` output (English) and WLAN profile XML – pure, unit-tested. */
export interface WlanInterface {
  name: string; description: string; mac: string; state: string; ssid: string; bssid: string; networkType: string; radioType: string;
  authentication: string; cipher: string; connectionMode: string; channel: string; rxMbps: string; txMbps: string; signal: number | null; profile: string;
}
export interface WlanNetwork { ssid: string; authentication: string; encryption: string; signal: number | null; channel: string; radioType: string; bssids: number }
export interface IpInfo { ipv4: string[]; ipv6: string[]; gateway: string[]; dns: string[] }
export interface EthernetAdapter { name: string; description: string; status: string; linkSpeed: string; mac: string; rxBytes: number; txBytes: number; ip: IpInfo | null }
export interface BtDevice { id: string; name: string; kind: 'classic' | 'le'; paired: boolean; canPair: boolean }

/** True when Windows blocks WLAN data because Location services are off (Windows 11 24H2+). */
export const locationBlocked = (text: string) => /location (services|permission)/i.test(text) && /wlan|network shell/i.test(text);

function kv(block: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const line of block.split(/\r?\n/)) {
    const i = line.indexOf(' : ');
    if (i < 0) continue;
    const k = line.slice(0, i).trim().toLowerCase();
    if (!m.has(k)) m.set(k, line.slice(i + 3).trim());
  }
  return m;
}

export function parseInterfaces(text: string): WlanInterface[] {
  const blocks = text.split(/\r?\n(?=\s*Name\s+: )/).filter((b) => /\bName\s+: /.test(b));
  return blocks.map((b) => {
    const m = kv(b);
    const sig = /(\d+)%/.exec(m.get('signal') ?? '');
    return {
      name: m.get('name') ?? '', description: m.get('description') ?? '', mac: m.get('physical address') ?? '', state: m.get('state') ?? '',
      ssid: m.get('ssid') ?? '', bssid: m.get('bssid') ?? m.get('ap bssid') ?? '', networkType: m.get('network type') ?? '', radioType: m.get('radio type') ?? '',
      authentication: m.get('authentication') ?? '', cipher: m.get('cipher') ?? '', connectionMode: m.get('connection mode') ?? '', channel: m.get('channel') ?? '',
      rxMbps: m.get('receive rate (mbps)') ?? '', txMbps: m.get('transmit rate (mbps)') ?? '', signal: sig ? Number(sig[1]) : null, profile: m.get('profile') ?? '',
    };
  });
}

export function parseNetworks(text: string): WlanNetwork[] {
  const out: WlanNetwork[] = [];
  const parts = text.split(/\r?\n(?=SSID \d+ : )/);
  for (const p of parts) {
    const head = /^SSID \d+ : ?(.*)$/m.exec(p);
    if (!head) continue;
    const m = kv(p);
    const signals = [...p.matchAll(/Signal\s+: (\d+)%/g)].map((x) => Number(x[1]));
    out.push({
      ssid: head[1].trim(), authentication: m.get('authentication') ?? '', encryption: m.get('encryption') ?? '',
      signal: signals.length ? Math.max(...signals) : null, channel: m.get('channel') ?? '', radioType: m.get('radio type') ?? '',
      bssids: (p.match(/BSSID \d+\s+: /g) ?? []).length,
    });
  }
  return out.filter((n) => n.ssid).sort((a, b) => (b.signal ?? 0) - (a.signal ?? 0));
}

export function parseProfiles(text: string): string[] {
  return [...text.matchAll(/(?:All User|Current User|User) Profile\s+: (.+)$/gm)].map((m) => m[1].trim()).filter(Boolean);
}

const xmlEsc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!));

/** WLAN profile XML for `netsh wlan add profile` (WPA3-Personal, WPA2-Personal, WPA-Personal or open). */
export function buildProfileXml(ssid: string, password: string, authentication: string): string {
  const a = authentication.toLowerCase();
  const open = a === 'open' || a === '';
  const auth = open ? 'open' : a.includes('wpa3') ? 'WPA3SAE' : a.startsWith('wpa-') || a === 'wpa-personal' ? 'WPAPSK' : 'WPA2PSK';
  const enc = open ? 'none' : auth === 'WPAPSK' ? 'TKIP' : 'AES';
  if (!open && (password.length < 8 || password.length > 63)) throw new Error('PASSWORD MUST BE 8–63 CHARACTERS');
  return `<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
  <name>${xmlEsc(ssid)}</name>
  <SSIDConfig><SSID><name>${xmlEsc(ssid)}</name></SSID></SSIDConfig>
  <connectionType>ESS</connectionType>
  <connectionMode>auto</connectionMode>
  <MSM><security>
    <authEncryption><authentication>${auth}</authentication><encryption>${enc}</encryption><useOneX>false</useOneX></authEncryption>${open ? '' : `
    <sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>${xmlEsc(password)}</keyMaterial></sharedKey>`}
  </security></MSM>
</WLANProfile>`;
}

/** bits/s from two byte counters sampled `ms` apart. */
export const rateBps = (prev: number, cur: number, ms: number) => (ms > 0 && cur >= prev ? ((cur - prev) * 8 * 1000) / ms : 0);
export function fmtRate(bps: number): string {
  if (bps >= 1e9) return `${(bps / 1e9).toFixed(2)} Gbit/s`;
  if (bps >= 1e6) return `${(bps / 1e6).toFixed(2)} Mbit/s`;
  if (bps >= 1e3) return `${(bps / 1e3).toFixed(1)} kbit/s`;
  return `${Math.round(bps)} bit/s`;
}
