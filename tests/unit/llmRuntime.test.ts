import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runtimeCommand } from '../../src/main/llm';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ggllm-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('AI runtime start command', () => {
  it('Windows: runs the exe directly', () => {
    expect(runtimeCommand('E:\\GRAYGUSE_AI\\runtime\\llama-server.exe', ['-m', 'x'], 'win32')[0]).toBe('E:\\GRAYGUSE_AI\\runtime\\llama-server.exe');
  });
  it('Linux: executable runtime runs directly with its libraries on LD_LIBRARY_PATH', () => {
    const exe = path.join(dir, 'llama-server'); fs.writeFileSync(exe, ''); fs.chmodSync(exe, 0o755);
    const [cmd, args, env] = runtimeCommand(exe, ['-m', 'x'], 'linux');
    expect(cmd).toBe(exe); expect(args).toEqual(['-m', 'x']);
    expect(env.LD_LIBRARY_PATH?.split(':')[0]).toBe(dir);
  });
  it('Linux: non-executable runtime (FAT/exFAT USB) starts through the system loader, still from the stick', () => {
    const exe = path.join(dir, 'llama-server-noexec'); fs.writeFileSync(exe, ''); fs.chmodSync(exe, 0o644);
    const [cmd, args] = runtimeCommand(exe, ['-m', 'x'], 'linux');
    expect(cmd).toMatch(/ld-linux-x86-64\.so\.2$/);
    expect(args).toEqual([exe, '-m', 'x']);
  });
});
