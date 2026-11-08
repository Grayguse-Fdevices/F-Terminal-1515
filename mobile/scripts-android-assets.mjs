// Copies dist/lite into the asset folder used by android/app/build.gradle.
import fs from 'node:fs';
for (const app of ['lite']) {
  const out = `dist/${app}-assets/public`;
  fs.rmSync(`dist/${app}-assets`, { recursive: true, force: true });
  fs.cpSync(`dist/${app}`, out, { recursive: true });
  fs.copyFileSync('android/app/src/main/assets/capacitor.config.json', `dist/${app}-assets/capacitor.config.json`);
  if (fs.existsSync('android/app/src/main/assets/capacitor.plugins.json')) fs.copyFileSync('android/app/src/main/assets/capacitor.plugins.json', `dist/${app}-assets/capacitor.plugins.json`);
}
console.log('android assets ready');
