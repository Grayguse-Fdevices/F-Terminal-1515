// Builds go-pmtiles (BSD-3-Clause) for Linux and Windows from source with Go (proxy.golang.org) into
// resources/pmtiles-linux and resources/pmtiles-win – the built-in map installer runs it. Binaries are not kept in git.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const VER = 'v1.31.2';
const bin = path.join(os.homedir(), 'go', 'bin');
for (const [goos, dir, src, name] of [['linux', 'pmtiles-linux', 'go-pmtiles', 'pmtiles'], ['windows', 'pmtiles-win', path.join('windows_amd64', 'go-pmtiles.exe'), 'pmtiles.exe']]) {
  const out = path.resolve('resources', dir, name);
  if (fs.existsSync(out)) { console.log(`  • ${dir}/${name} present`); continue; }
  execFileSync('go', ['install', '-ldflags=-s -w', `github.com/protomaps/go-pmtiles@${VER}`], { stdio: 'inherit', env: { ...process.env, GOOS: goos, GOARCH: 'amd64', CGO_ENABLED: '0', GOBIN: '' } });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.copyFileSync(path.join(bin, src), out); fs.chmodSync(out, 0o755);
  console.log(`  • built ${dir}/${name}`);
}
