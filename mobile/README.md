# GrayGuse phone apps (Beta 4)

Two Android apps from one code base:

| App | Package | Contents |
|---|---|---|
| **GrayGuse Terminal Lite** | `au.grayguse.terminallite` | UAV Cockpit (DJI via this phone, terminal bridge), Maps Offline, Image Analyse, Office, Medical Logs (sync with the terminal) |
| **FT1515** | `au.grayguse.ft1515` | Live overview of the terminal: weather/GPS, coms (radio type, channel, transcriptions), messages |

Web layer: React + TypeScript (`src/lite`, `src/ft1515`, `src/shared`), reusing the terminal's `src/core`.
Native layer: Capacitor 8 (`android/`) with the GrayGuse plugins `GgLink` (certificate-pinned link to the terminal),
`GgDevice` (keep-awake, battery, ZEROISE lock + wipe) and, in Lite, `GgDji` (DJI Mobile SDK v5).

## Build

Requirements: Node 22, JDK 17+, Android SDK (platform 36, build-tools) – `ANDROID_HOME` set.

```bash
npm ci
npm run android:prepare            # builds both web layers, syncs Capacitor, fills the per-app asset folders
cd android && ./gradlew assembleLiteRelease assembleFt1515Release
```

DJI App Key: create an app at developer.dji.com for package `au.grayguse.terminallite` and put
`DJI_API_KEY_LITE=<key>` in `android/local.properties` (not committed). Release signing: configure a keystore
in `android/app/build.gradle` or sign the APKs with `apksigner`.

## Try it without a phone

```bash
npm run build && npx vite preview --mode lite      # PREVIEW mode: no DJI, unpinned link, prompt instead of QR camera
```

## Status

The web layer is tested end to end against the terminal (`tests/e2e/beta4e.spec.ts`). The Android project and
the native plugins were written against Capacitor 8.5 and DJI MSDK v5.18 (API checked against the SDK's
published classes) but could not be compiled in the build environment (Android SDK download blocked) –
compile and test on a real phone + DJI controller before field use.
