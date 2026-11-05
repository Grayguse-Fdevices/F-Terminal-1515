// Copies dist/lite and dist/ft1515 into the per-flavour asset folders used by android/app/build.gradle.
import fs from 'node:fs';
for (const app of ['lite', 'ft1515']) {
  const out = `dist/${app}-assets/public`;
  fs.rmSync(`dist/${app}-assets`, { recursive: true, force: true });
  fs.cpSync(`dist/${app}`, out, { recursive: true });
  if (app === 'ft1515') fs.rmSync(`${out}/maps`, { recursive: true, force: true }); // FT1515 has no map
  fs.copyFileSync('android/app/src/main/assets/capacitor.config.json', `dist/${app}-assets/capacitor.config.json`);
  if (fs.existsSync('android/app/src/main/assets/capacitor.plugins.json')) fs.copyFileSync('android/app/src/main/assets/capacitor.plugins.json', `dist/${app}-assets/capacitor.plugins.json`);
}
console.log('android assets ready');
