import type { CapacitorConfig } from '@capacitor/cli';

// One Android app: GrayGuse Terminal Lite (flavour "lite"). Its web layer comes from dist/lite (android/app/build.gradle).
const config: CapacitorConfig = {
  appId: 'au.grayguse.terminallite',
  appName: 'GrayGuse Terminal Lite',
  webDir: 'dist/lite',
  android: { allowMixedContent: false, captureInput: true, webContentsDebuggingEnabled: false, backgroundColor: '#00000000' },
  server: { androidScheme: 'https' },
};
export default config;
