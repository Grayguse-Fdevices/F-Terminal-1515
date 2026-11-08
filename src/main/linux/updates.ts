/** Find and check signed updates on removable drives; apply via the root helper (which checks the signature again). */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { checkApplicable, parseManifest, UPDATE_DIR, type UpdateManifest } from '../../core/update';
import { runRoot } from './terminal';

export const UPDATE_KEY = '/etc/grayguse/update-key.pem';
const keyPath = () => process.env.GRAYGUSE_UPDATE_KEY ?? UPDATE_KEY;

export interface FoundUpdate {
  dir: string;
  manifest: UpdateManifest | null;
  signature: 'valid' | 'invalid' | 'missing' | 'no-key';
  packageOk: boolean | null;
  applicable: boolean;
  reason: string;
}

export function terminalId(): string {
  try { const j = JSON.parse(fs.readFileSync(process.env.GRAYGUSE_TERMINAL_JSON ?? '/etc/grayguse/terminal.json', 'utf8')) as { terminalId?: string }; return j.terminalId || 'UNSET'; } catch { return 'UNSET'; }
}

function sha256File(p: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(p).on('data', (d) => h.update(d)).on('error', reject).on('end', () => resolve(h.digest('hex')));
  });
}

export async function inspectUpdate(dir: string, ctx: { version: string; applied: string[] }): Promise<FoundUpdate> {
  const f: FoundUpdate = { dir, manifest: null, signature: 'missing', packageOk: null, applicable: false, reason: '' };
  let text: Buffer;
  try { text = fs.readFileSync(path.join(dir, 'update.json')); } catch { f.reason = 'NO update.json'; return f; }
  try { f.manifest = parseManifest(text.toString('utf8')); } catch (e) { f.reason = (e as Error).message; return f; }
  let sig: Buffer | null = null;
  try { sig = fs.readFileSync(path.join(dir, 'update.json.sig')); } catch { /* missing */ }
  if (!sig) { f.reason = 'NOT SIGNED (update.json.sig MISSING)'; return f; }
  let key: crypto.KeyObject;
  try { key = crypto.createPublicKey(fs.readFileSync(keyPath())); } catch { f.signature = 'no-key'; f.reason = 'NO UPDATE KEY INSTALLED ON THIS TERMINAL'; return f; }
  let good = false;
  try { good = sig.length === 64 && crypto.verify(null, text, key, sig); } catch { good = false; }
  f.signature = good ? 'valid' : 'invalid';
  if (!good) { f.reason = 'SIGNATURE DOES NOT MATCH THIS TERMINAL\'S UPDATE KEY'; return f; }
  if (f.manifest.package) {
    try { f.packageOk = (await sha256File(path.join(dir, f.manifest.package.file))) === f.manifest.package.sha256; } catch { f.packageOk = false; }
    if (!f.packageOk) { f.reason = 'PACKAGE FILE MISSING OR DAMAGED (SHA-256)'; return f; }
  }
  const v = checkApplicable(f.manifest, { terminalId: terminalId(), ...ctx });
  f.applicable = v.ok; f.reason = v.ok ? 'READY' : v.reason;
  return f;
}

export async function scanUpdates(roots: string[], ctx: { version: string; applied: string[] }): Promise<FoundUpdate[]> {
  const out: FoundUpdate[] = [];
  for (const r of roots) {
    const d = path.join(r, UPDATE_DIR);
    try { if (fs.statSync(d).isDirectory()) out.push(await inspectUpdate(d, ctx)); } catch { /* none */ }
  }
  return out;
}

/** Install the package (root helper re-verifies, runs dpkg, reboots). */
export function applyPackage(dir: string) { return runRoot(['apply-update', dir], undefined, 600_000); }
export function setSystemTimeZone(tz: string) { return runRoot(['timezone', tz], undefined, 20_000); }
