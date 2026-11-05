# Beta 4 specification (approved 05NOV2026)

Source: user request + answers A–Q.

1. **UAV / DJI** – DJI Mobile SDK v5 via an Android bridge (GrayGuse Lite UAV module) on DJI RC or phone + RC.
   Target aircraft: DJI Mini 3 Pro / Mini 4 Pro (original Mavic Pro is not supported by MSDK v5). Thermal camera mod =
   second video source. Terminal ↔ bridge over WLAN/hotspot with QR pairing, USB fallback.
   Keys: W/A/S/D fwd/left/back/right (hold = move, release = hover); ↑/↓ altitude up/down; ←/→ yaw left/right;
   Q/E speed limit ±10 % (0–100 %, start 30 %); G toggles arrows between flight and camera (gimbal) panning;
   R visible ↔ IR camera; T payload drop (double press within 2 s, "DROP ARMED"). Bottom panel shows the
   controls with key-cap icons.
2. **Radio** – Baofeng (model TBD) via USB audio/PTT interface (Digirig-type). Programming cable = channel memories
   only (deferred until model known).
3. **Map grid** – grey lines; ruler labels on top/bottom rotated 45°; side horizontal. Search box: place name
   (all Australia, GeoNames pop ≥ 1000 incl. Wollongbar), lat/long, or GR.
4. **UAV units** – Aviation (kt, ft, ft/min, hPa) or Metric (km/h, m, m/s, hPa).
5. **Messages** – green/magenta: `MSG - CELLULAR MSG: (sender)`, `MSG - INCOMING CALL CELL: (sender)`,
   `MSG - SIGNAL APP MSG: (sender)`, `MSG - SIGNAL APP CALL: (sender)`.
6. **Battery** – warnings at 25/15/10 %; at 5 % `TERMINAL BATTERY CRITICAL - SLEEPING` with 15 s countdown,
   STAY AWAKE / CANCEL (cancel keeps the computer awake); re-warn every 5 min on battery; no sleep while
   piloting (UAV link) or Medical Logs open.
7. **Browser** – start page: globe + flashing red "INSECURE DURING OPS – NOT FOR OPERATIONAL USE" + search bar;
   other text moves to the manual.
8. **Message tone** – a 4th distinct tone (short rising two-note chirp) for every message.
9. **Android** – "GrayGuse Terminal Lite" (UAV cockpit with camera preview + GrayGuse HUD overlay and an
   extendable sidebar arrow; maps offline from micro-SD packs; image analyse; office; medical logs with
   SYNC to the terminal for the same signed-in user) and a separate app "FT1515" (connectivity only: live
   terminal weather/GPS, messages, coms – channel, radio type, transcription; no audio). Capacitor (same UI,
   larger touch targets), landscape, starts in Night, Android 10+, APK sideload. Bottom bar = function buttons;
   zeroise = sign out + wipe app data + lock phone.
10. **Transcription** – built into GrayGuse (whisper.cpp), no USB needed.
11. **Manuals** – main manual updated (Beta 4 + Lite with 1515), new "External setup" section (Signal,
    map packs, imagery, connectivity, DJI, radio), new Lite manual.
12. **Downloader** – GrayGuse and the Imagery Downloader must run together.
