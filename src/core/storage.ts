/**
 * Atomic JSON file storage with corruption detection.
 * Writes go to a temp file then rename; the previous good copy is kept as .bak.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

export type LoadResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'missing' }
  | { status: 'corrupt'; error: string; recoveredFromBackup?: T };

export async function loadJson<T>(file: string, validate: (v: unknown) => v is T): Promise<LoadResult<T>> {
  let raw: string;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { status: 'missing' };
    return { status: 'corrupt', error: String(e) };
  }
  try {
    const v = JSON.parse(raw);
    if (validate(v)) return { status: 'ok', data: v };
    throw new Error('schema validation failed');
  } catch (e) {
    let recovered: T | undefined;
    try {
      const b = JSON.parse(await fs.readFile(file + '.bak', 'utf8'));
      if (validate(b)) recovered = b;
    } catch { /* no usable backup */ }
    return { status: 'corrupt', error: String(e), recoveredFromBackup: recovered };
  }
}

export async function saveJson(file: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    await fs.copyFile(file, file + '.bak');
  } catch { /* first write: nothing to back up */ }
  await fs.rename(tmp, file);
}
