// Builds release-linux/GRAYGUSE-1.1-INSTALL (copy to the install USB) and GrayGuse-Signing-Tools (administrator's PC),
// each zipped and split into < 95 MB parts for the GitHub downloads branch (joined with JOIN-FILES.cmd / cat).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const out = path.resolve('release-linux');
const deb = path.resolve('release', `grayguse_${pkg.version}_amd64.deb`);
if (!fs.existsSync(deb)) throw new Error(`${deb} missing – run npm run dist:linux first`);
fs.rmSync(out, { recursive: true, force: true });
const inst = path.join(out, 'GRAYGUSE-1.1-INSTALL');
fs.mkdirSync(path.join(inst, 'files'), { recursive: true });
fs.copyFileSync(deb, path.join(inst, path.basename(deb)));
for (const f of ['setup-grayguse.sh', 'setup-audio.sh', 'gg-root', 'README.txt']) fs.copyFileSync(path.join('packaging/linux', f), path.join(inst, f));
for (const f of fs.readdirSync('packaging/linux/files')) fs.copyFileSync(path.join('packaging/linux/files', f), path.join(inst, 'files', f));
for (const f of ['setup-grayguse.sh', 'setup-audio.sh', 'gg-root']) fs.chmodSync(path.join(inst, f), 0o755);
const sign = path.join(out, 'GrayGuse-Signing-Tools');
fs.mkdirSync(sign);
for (const f of fs.readdirSync('packaging/signing')) fs.copyFileSync(path.join('packaging/signing', f), path.join(sign, f));

const sums = [];
const zip = (dir) => {
  const name = `${path.basename(dir)}-${pkg.version}.zip`;
  execFileSync('zip', ['-r', '-q', '-X', name, path.basename(dir)], { cwd: out });
  sums.push(execFileSync('sha256sum', [name], { cwd: out }).toString().trim());
  return name;
};
zip(inst); zip(sign);
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), `${sums.join('\n')}\n`);
console.log(execFileSync('ls', ['-la', out]).toString());
