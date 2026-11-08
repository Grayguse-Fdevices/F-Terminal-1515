/**
 * GrayGuse 1.1 Linux terminal (Debian kiosk on the F-TERMINAL 1515).
 * Privileged actions go through ONE root-owned helper, /usr/lib/grayguse/gg-root, which the kiosk user may run
 * with sudo for exactly that path (see packaging/linux). Tests point GRAYGUSE_ROOT_HELPER at a fake helper.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';

export const TERMINAL_MARKER = '/etc/grayguse/terminal.json';
export const ROOT_HELPER = '/usr/lib/grayguse/gg-root';

export function isLinuxTerminal(): boolean {
  if (process.platform !== 'linux') return false;
  if (process.env.GRAYGUSE_LINUX_TERMINAL === '1') return true;
  try { return fs.existsSync(TERMINAL_MARKER); } catch { return false; }
}

export interface HelperResult { code: number; out: string; err: string }

/** Run the root helper: `sudo -n gg-root <args…>` (or the test override directly). Optional stdin (e.g. a passphrase). */
export function runRoot(args: string[], stdin?: string, timeoutMs = 120_000): Promise<HelperResult> {
  const override = process.env.GRAYGUSE_ROOT_HELPER;
  const [cmd, argv] = override ? [override, args] : ['sudo', ['-n', ROOT_HELPER, ...args]];
  return new Promise((resolve) => {
    let out = '', err = '';
    const p = spawn(cmd, argv, { stdio: ['pipe', 'pipe', 'pipe'] });
    const t = setTimeout(() => { p.kill('SIGKILL'); resolve({ code: 124, out, err: 'TIMED OUT' }); }, timeoutMs);
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => { clearTimeout(t); resolve({ code: 127, out, err: e.message }); });
    p.on('close', (code) => { clearTimeout(t); resolve({ code: code ?? 1, out, err }); });
    if (stdin !== undefined) p.stdin.end(stdin); else p.stdin.end();
  });
}

/** Disk Passphrase check (cryptsetup --test-passphrase on the encrypted system disk). */
export async function verifyDiskPassphrase(passphrase: string): Promise<boolean> {
  if (!passphrase || passphrase.length > 512) return false;
  const r = await runRoot(['verify-disk-passphrase'], `${passphrase}`);
  return r.code === 0;
}

/** Destroy all LUKS key slots of the internal disk, then power off. Resolves only if it failed. */
export async function zeroiseDisk(): Promise<HelperResult> {
  return runRoot(['zeroise'], undefined, 300_000);
}

/** Attempts guard for the sign-in-screen zeroise (Disk Passphrase): 3 wrong tries lock it for 5 minutes. */
export class PassphraseGuard {
  private fails = 0;
  private lockedUntil = 0;
  constructor(private now = () => Date.now()) {}
  locked() { return this.now() < this.lockedUntil; }
  fail() { this.fails++; if (this.fails >= 3) { this.fails = 0; this.lockedUntil = this.now() + 5 * 60_000; } }
  ok() { this.fails = 0; }
}
