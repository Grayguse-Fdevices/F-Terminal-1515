import type { CapacitorConfig } from '@capacitor/cli';

// One Android project, two apps (product flavours): "lite" = GrayGuse Terminal Lite, "ft1515" = FT1515.
// The web layer for each comes from dist/lite and dist/ft1515 (see android/app/build.gradle sourceSets).
const config: CapacitorConfig = {
  appId: 'au.grayguse.terminallite',
  appName: 'GrayGuse Terminal Lite',
  webDir: 'dist/lite',
  android: { allowMixedContent: false, captureInput: true, webContentsDebuggingEnabled: false, backgroundColor: '#00000000' },
  server: { androidScheme: 'https' },
};
export default config;
