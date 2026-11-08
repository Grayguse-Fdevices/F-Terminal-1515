// Builds release/GrayGuse-F-TERMINAL-<version>-Setup-x64.exe from release/win-unpacked with makensis
// (Linux, macOS or Windows; no Wine needed). makensis comes from electron-builder's NSIS download.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
// Windows Beta 5 is built from the 1.1 code as 1.1.0-beta.5 (GG_VERSION overrides the package version).
if (process.env.GG_VERSION) pkg.version = process.env.GG_VERSION;
const nsisRoot = path.join(os.homedir(), '.cache', 'electron-builder', 'nsis', 'nsis-3.0.4.1');
const localAppNsis = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'electron-builder', 'Cache', 'nsis', 'nsis-3.0.4.1') : '';
const candidates = process.platform === 'win32'
  ? [path.join(localAppNsis, 'Bin', 'makensis.exe'), path.join(nsisRoot, 'Bin', 'makensis.exe')]
  : [path.join(nsisRoot, process.platform === 'darwin' ? 'mac' : 'linux', 'makensis')];
const makensis = process.env.MAKENSIS ?? candidates.find((p) => fs.existsSync(p));
if (!makensis) throw new Error('makensis not found – run "npm run dist:win" once (it downloads NSIS) or set MAKENSIS');
const src = path.resolve('release/win-unpacked');
if (!fs.existsSync(path.join(src, 'GrayGuse.exe'))) throw new Error('release/win-unpacked missing – run electron-builder first');
const out = path.resolve(`release/GrayGuse-F-TERMINAL-${pkg.version}-Setup-x64.exe`);
const env = { ...process.env, NSISDIR: nsisRoot };
execFileSync(makensis, ['-V2', `-DVERSION=${pkg.version}`, `-DVPVERSION=${pkg.version.split('-')[0]}.0`, `-DSRC=${src}`, `-DOUTFILE=${out}`, path.resolve('build/installer.nsi')], { stdio: 'inherit', env, cwd: path.resolve('build') });
console.log(`installer: ${out} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`);
