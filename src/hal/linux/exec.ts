import { execFile } from 'node:child_process';
/** Run a tool with a timeout; never throws (code -1 when it could not start). */
export function run(cmd: string, args: string[], timeoutMs = 15_000): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' } }, (e, out, err) => {
      const code = e ? (typeof (e as { code?: unknown }).code === 'number' ? (e as { code: number }).code : -1) : 0;
      resolve({ code, out: String(out ?? ''), err: String(err ?? (e ? e.message : '')) });
    });
  });
}
