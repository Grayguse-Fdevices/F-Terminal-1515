// electron-builder afterPack hook: embeds the GrayGuse icon and version info into GrayGuse.exe
// using resedit (pure JavaScript – no Wine needed when building on Linux).
import fs from 'node:fs';
import path from 'node:path';
import * as ResEdit from 'resedit';

export default async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const exePath = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe`);
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.resolve('build/icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const id = groups[0]?.id ?? 1;
  const lang = groups[0]?.lang ?? 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, ico.icons.map((i) => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const v = ctx.packager.appInfo.version.split(/[.-]/).map((n) => parseInt(n, 10)).filter((n) => !Number.isNaN(n));
    vi.setFileVersion(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0, 0, 1033);
    vi.setProductVersion(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0, 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, {
      FileDescription: 'GrayGuse F-TERMINAL 1515', ProductName: 'GrayGuse', CompanyName: 'GrayGuse',
      LegalCopyright: 'GrayGuse beta', OriginalFilename: 'GrayGuse.exe', InternalName: 'GrayGuse',
    });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log(`  • GrayGuse icon + version embedded in ${path.basename(exePath)}`);
}
