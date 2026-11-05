#!/usr/bin/env python3
"""GrayGuse Terminal Lite & FT1515 User Guide (Beta 4)."""
from hb_common import *

VER = "0.4.0-beta.4"
ISSUE = "Issue 1 · 05 NOV 2026"
M = Manual(
    name="lite", cover_title="TERMINAL LITE & FT1515", cover_sub="User guide · Android companion apps for the F-TERMINAL 1515",
    header_title="TERMINAL LITE & FT1515 · USER GUIDE", version=VER, issue=ISSUE,
    plate=[("APPS", "GrayGuse Terminal Lite · FT1515"), ("VERSION", VER), ("FOR TERMINAL", f"F-TERMINAL 1515 · S/N {SN}"), ("ARN", ARN), ("NSN", NSN), ("WEB", WEB)],
    cover_ids=[("APPS", "Terminal Lite · FT1515"), ("VERSION", f"{VER} · Android"), ("TERMINAL", f"S/N {SN}"), ("NSN", NSN)],
    back_line=f"GrayGuse Terminal Lite · FT1515 · for F-TERMINAL 1515 S/N {SN}",
    filename="GrayGuse-Terminal-Lite-and-FT1515-User-Guide.pdf",
)

M.sec(1, "Important notices", f"""
{note("warn", "WARNING – BETA SOFTWARE.", "These apps are Beta 4 prototypes and are not certified for operational, aviation or medical use. The web part of the apps has been tested; the Android build and the DJI connection must be tested on your own phone and aircraft before relying on them.")}
{note("warn", "WARNING – FLYING.", "Keep the DJI controller in your hands whenever the aircraft flies. Fly under CASA rules and check DJI's no-fly zones.")}
{note("caution", "CAUTION – ENCRYPTION KEY.", "Medical logs on the phone are encrypted with your encryption key. It is never stored; if it is lost, the logs cannot be opened.")}
{note("info", "NOTE.", "The apps start in Night mode (red). Press F2 NIGHT for normal colours.")}
""")

M.sec(2, "The two apps", f"""
{table(["", "GrayGuse Terminal Lite", "FT1515"], [
 ["Purpose", "Field apps on the phone; fly DJI aircraft; sync medical logs with the terminal", "Live overview of the terminal (connectivity only)"],
 ["Applications", "UAV Cockpit · Maps Offline · Image Analyse · Office · Medical Logs", "Weather & position · Coms (radio type, channel, transcriptions) · Messages · Terminal status"],
 ["User data", "Yes – after signing in with your GrayGuse user", "None"],
 ["Needs the terminal", "First sign-in and medical sync; terminal bridge for flying from the keyboard", "Always (shows what the terminal shows)"]])}
<div class="two">{img("b4-lite-landing", "GrayGuse Terminal Lite – launcher")}{img("b4-ft1515", "FT1515 – terminal overview")}</div>
<h3>Requirements</h3>
{ul("Android 10 or later, landscape use. A phone with a micro-SD slot is useful for map packs.",
    "For flying: a DJI aircraft supported by DJI Mobile SDK v5 (Mini 3 / Mini 3 Pro / Mini 4 Pro and DJI Enterprise models) and its controller.",
    "The F-TERMINAL 1515 on the same network: its WLAN, or the phone's hotspot with the terminal connected to it.")}
""")

M.sec(3, "Installing and pairing", f"""
<h3>Install</h3>
{steps("Copy <b>GrayGuse-Terminal-Lite.apk</b> and/or <b>FT1515.apk</b> to the phone.", "Open the file and allow installing from that source when Android asks.", "Open the app. Allow location (Maps, GPS), camera (scanning pairing codes) and, for Lite with a DJI controller, the USB accessory.", "Optional: side panel › <b>ALLOW SCREEN LOCK</b>, so ZEROISE can also lock the phone.")}
<h3>Pair with the terminal</h3>
{steps("Terminal: <b>SysFunc Admin › Companion devices › PAIR A PHONE</b>. A QR code appears (one use, 10 minutes).", "Phone: <b>PAIR WITH TERMINAL</b> and scan the code.", "The status bar shows <b>TERMINAL ONLINE</b>. Pairing is kept; the app reconnects by itself (every 15 s while out of reach).")}
{img("b4-companions", "The terminal lists paired phones; REMOVE disconnects a phone for good", "85%")}
""")

M.sec(4, "Signing in (Terminal Lite)", f"""
{img("b4-lite-signin", "Lite sign-in – starts in Night mode", "80%")}
{ul("Use your <b>GrayGuse username and password</b> (the same as on the terminal).",
    "The <b>first sign-in on a phone</b> needs the terminal online – it checks the password. After that, that user can also sign in offline on this phone.",
    "Wrong passwords are counted by the terminal: three wrong attempts end that connection.",
    "SIGN OUT is in the side panel.")}
""")

M.sec(5, "The screen", f"""
{table(["Area", "Description"], [
 ["Status bar (top)", "Local time and ZULU time, date, TERMINAL ONLINE / OFFLINE / ISOLATED, the signed-in user, phone battery."],
 ["Main area", "The current application. Apps keep their state while you switch."],
 ["Side panel (right)", "Settings and controls for the current app. The <b>arrow</b> on the right edge extends or hides it – in UAV Cockpit it starts hidden so the camera picture fills the screen."],
 ["Function bar (bottom)", "The terminal's function keys as large buttons (below)."]])}
<h3>Function bar</h3>
{table(["Button", "Lite", "FT1515"], [
 [kbd("F1") + " QUIET", "Black screen and silence; tap to wake", "Same"],
 [kbd("F2") + " NIGHT", "Red monochrome screen (default at start)", "Same"],
 [kbd("F3") + " ISOLATE", "Cuts the link to the terminal (and the UAV bridge); press again to restore", "Cuts the link"],
 [kbd("F5") + " UAV · " + kbd("F6") + " MAPS · " + kbd("F7") + " IMAGE · " + kbd("F8") + " OFFICE · MEDICAL", "Open the applications", "—"],
 [kbd("ZEROISE"), "Hold 3 s, then confirm: signs out, deletes all GrayGuse data on the phone (unsynced logs are lost; pairing removed) and locks the phone if allowed", "Same (removes pairing)"]])}
{note("info", "NOTE.", "An ordinary Android app cannot switch the phone off. ZEROISE wipes the app's data, closes it and locks the screen instead.")}
<p>Messages appear at the top in the GrayGuse style (green frame, MSG) with the message tone; warnings in red.</p>
""")

M.sec(6, "Applications (Terminal Lite)", "")

M.sub("s6-1", "6.1 UAV Cockpit", f"""
{img("b4-lite-uav", "UAV Cockpit – the DJI camera picture appears under the display when an aircraft is connected", "90%")}
{steps("Plug the phone into the DJI controller (or run Lite on a DJI RC Plus) and switch on the aircraft.", "Open UAV. The side panel shows the aircraft model when connected (the first start needs internet for DJI registration).", "Fly with the controller's sticks. Large buttons: <b>TAKE OFF</b>, <b>HOLD</b>, <b>RTH</b>, <b>LAND</b>, <b>VIS/IR</b>, <b>DROP ×2</b> (press twice within 2 s). PHOTO / REC / STOP are in the side panel.", "Units: side panel › AVIATION (kt, ft, ft/min) or METRIC (km/h, m, m/s).")}
<h3>Flying from the terminal (bridge)</h3>
{steps("Terminal: UAV Cockpit › <b>CONNECT UAV</b> – a code appears.", "Lite: UAV › side panel › <b>LINK TO TERMINAL</b> and scan it. The status bar shows <b>UAV BRIDGE</b>.", "The terminal now flies with W A S D, arrows, Q/E speed, G camera, R IR and T drop; video and telemetry go to the terminal.", "UNLINK TERMINAL ends it. If the terminal goes quiet for 0.5 s the aircraft hovers; the controller's sticks and pause/RTH button always win.")}
{note("info", "THERMAL MOD AND DROP RIG.", "A thermal camera that is not part of the DJI aircraft is a separate video source. DROP pulses the aircraft's bottom light, which triggers common Mini drop rigs.")}
""")

M.sub("s6-2", "6.2 Maps Offline", f"""
{img("b4-lite-maps", "Maps with search and the grid-reference readout", "90%")}
{ul("Shows the built-in low-detail map of Australia until you choose a map pack.",
    "<b>CHOOSE MAP PACK (SD CARD)</b>: pick the .pmtiles file copied from the terminal (GRAYGUSE PC › NAV › maps). Choose it again after restarting the app.",
    "Phone GPS: your position and its grid reference in the side panel; <b>CENTRE ON ME</b>.",
    "Search: place name (all Australia), lat/long or grid reference – same as on the terminal.",
    "The readout shows the grid reference and lat/long of the map centre (circle).")}
<p class="small">Google Maps' downloaded areas cannot be used by other apps, so GrayGuse uses its own map packs.</p>
""")

M.sub("s6-3", "6.3 Image Analyse", f"""
{ul("<b>CHOOSE PHOTOS</b> opens Android's picker: Photos, Files or the micro-SD card.",
    "Tap the photo: a dot with a label (P1, P2 …).",
    "<b>CHAIN ON</b>: each tap joins the new dot to the last one with a line; CHAIN OFF ends the line. (Touch screens have no Shift key.)",
    "Long-press a dot or line to name or delete it.",
    "ZOOM +/−, brightness, contrast, ROTATE 90°.",
    "<b>EXPORT JPEG</b> saves the photo with marks and adjustments to Documents/GrayGuse.")}
""")

M.sub("s6-4", "6.4 Office", f"""
{img("b4-lite-office", "Office – calculator", "80%")}
{ul("NOTES with the [SEC=OFFICIAL] marking (same format as the terminal).", "CALCULATOR (scientific, with history).", "TIME: stopwatches with RECORD (split times) and 5/10/30-minute countdowns; a finished countdown sounds the alert tone.")}
""")

M.sub("s6-5", "6.5 Medical Logs", f"""
{img("b4-lite-medical", "Medical Logs after a sync", "85%")}
{steps("Open MEDICAL and enter your <b>encryption key</b> (asked every time).", "NEW CASEVAC or NEW MINOR; fill the single-column form; SAVE (encrypted on the phone).", "<b>SYNC WITH TERMINAL</b> (terminal online): logs missing on either side are copied; the newer copy of a changed log wins. The message shows how many went each way.")}
{ul("Logs stay encrypted on the phone, on the link and on the terminal; only the same user can open them.", "LOCK (side panel) or leaving Medical Logs locks them.")}
""")

M.sec(7, "FT1515", f"""
{img("b4-ft1515", "FT1515 overview")}
{table(["Card", "Shows"], [
 ["Weather", "Temperature, wind (direction, speed, gust), pressure, humidity – CURRENT or CACHED with its age, for the terminal's last weather position."],
 ["Position", "The terminal's GPS fix when a receiver is fitted."],
 ["Terminal", "Signed in or out, isolated (F3), terminal battery, UAV connection."],
 ["Coms", "Radio type (UHF/VHF/HF), simulated or USB radio, channel and PTT state. <b>No audio is played on the phone.</b>"],
 ["Radio transcriptions", "Each received (RX) and sent (TX) transmission with time, band, channel and the text recognised on the terminal."],
 ["Messages", "Incoming cellular and Signal messages and calls on the terminal; new ones also appear as MSG on the phone."]])}
<p>FT1515 has no access to user data, medical logs or radio audio. It updates every 2 seconds while the terminal is online.</p>
""")

M.sec(8, "Troubleshooting", table(["Symptom", "Likely cause", "Remedy"], [
 ["NOT PAIRED / pairing fails", "Code used or expired, different network.", "New code on the terminal (PAIR A PHONE); same WLAN or the phone's hotspot; allow GrayGuse on Private networks on the terminal."],
 ["TERMINAL OFFLINE", "Out of range, F3 on the terminal or ISOLATE on the phone.", "Check the network; release F3 / ISOLATE. The app retries every 15 s."],
 ["USER NOT FOUND ON THIS PHONE", "First sign-in needs the terminal.", "Connect and sign in once."],
 ["INCORRECT ENCRYPTION KEY", "Wrong key.", "Use the encryption key, not the password."],
 ["SYNC FAILED: SIGN IN FIRST", "The link reconnected.", "Sign out and in again while online, then SYNC."],
 ["DJI REGISTRATION FAILED", "No internet at first start, or the App Key does not match.", "Connect to the internet once; check the DJI App Key of your build."],
 ["UAV: NOT CONNECTED", "Controller not plugged in, USB accessory not allowed, aircraft off.", "Re-plug, allow GrayGuse for the USB accessory, switch the aircraft on."],
 ["Bridge cannot reach the terminal", "Different network or an old code.", "Same network; NEW CODE on the terminal; scan again."],
 ["No GPS fix", "Location not allowed or indoors.", "Allow location for GrayGuse Lite; go outside."],
 ["Map is low detail", "No map pack chosen this session.", "CHOOSE MAP PACK (SD CARD)."],
 ["ZEROISE did not lock the phone", "Screen-lock permission not given.", "Side panel › ALLOW SCREEN LOCK."]], "trouble"))

M.sec(9, "Specifications", table(["Item", "Specification"], [
 ["Apps", "GrayGuse Terminal Lite (au.grayguse.terminallite) · FT1515 (au.grayguse.ft1515)"], ["Version", VER],
 ["Platform", "Android 10+ (arm64), landscape; Capacitor 8 with GrayGuse native plugins"],
 ["Terminal link", "TLS WebSocket pinned to the terminal certificate from the pairing code; ports 18470–18480 (companion) and 18450–18460 (UAV bridge)"],
 ["Medical encryption", "AES-256-GCM with the user's data key (unwrapped on the phone with scrypt from the encryption key)"],
 ["DJI", "DJI Mobile SDK v5.18: telemetry 5 Hz, virtual stick ±660 at 10 Hz from the terminal, video to the terminal about 4 fps at 640 px"],
 ["Maps", "MapLibre GL 6, PMTiles packs, built-in Australia base map, GeoNames place search"]]))

M.sec(10, "Legal and contributors", f"""
<p>© 2026 GrayGuse F-Devices. GrayGuse, F-TERMINAL, FT1515 and the GrayGuse chevron are trade marks of GrayGuse F-Devices. DJI is a trade mark of SZ DJI Technology Co., Ltd.; Android is a trade mark of Google LLC; GrayGuse is not affiliated with them. Beta software provided "as is" for evaluation, without warranty to the extent permitted by law (the Australian Consumer Law is not excluded). Not for commercial use at this stage.</p>
<p>Open source: Capacitor (MIT), React (MIT), MapLibre GL JS (BSD-3-Clause), PMTiles (BSD-3-Clause), mgrs (MIT), scrypt-js (MIT), OkHttp (Apache-2.0), Natural Mono (SIL OFL 1.1). Map data © OpenStreetMap contributors (ODbL), Natural Earth; place names GeoNames (CC BY 4.0). DJI Mobile SDK used under DJI's developer terms.</p>
<p class="small">Identifiers, web address and support e-mail are illustrative placeholders for the beta programme.</p>
<h3>Contributors</h3>
<div class="contrib">
<div><b>Max Raguse</b><span>Founder, product owner and concept and interface designer.</span></div>
<div><b>Claude</b> (AI model by Anthropic)<span>Software engineering of the apps, the terminal link and this guide, to the founder's specification.</span></div>
</div>
""")

if __name__ == "__main__":
    M.build()
