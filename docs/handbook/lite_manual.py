#!/usr/bin/env python3
"""GrayGuse Terminal Lite User Guide (26.1.1) – includes the terminal overview that was the FT1515 app."""
from hb_common import *
from m2_common import MILESTONE, REGULATORY, RANGES, drones_table, logos_html

VER = "26.1.1"
ISSUE = "Issue 3 · 08 NOV 2026"
M = Manual(
    name="lite", cover_title="TERMINAL LITE", cover_sub="User guide · Android companion app for the F-TERMINAL 1515",
    header_title="TERMINAL LITE · USER GUIDE", version=VER, issue=ISSUE,
    plate=[("APP", "GrayGuse Terminal Lite"), ("VERSION", VER), ("FOR TERMINAL", f"F-TERMINAL 1515 · S/N {SN}"), ("ARN", ARN), ("NSN", NSN), ("WEB", WEB)],
    cover_ids=[("APP", "GrayGuse Terminal Lite"), ("VERSION", f"{VER} · Android"), ("TERMINAL", f"S/N {SN}"), ("NSN", NSN)],
    back_line=f"GrayGuse Terminal Lite {VER} · for F-TERMINAL 1515 S/N {SN}",
    filename="GrayGuse-Terminal-Lite-User-Guide.pdf",
)

M.sec(1, "Important notices", f"""
{note("warn", "WARNING – NOT CERTIFIED.", "These apps are not certified for aviation or medical use. Test the DJI connection with your own phone and aircraft in an open area before relying on it, and keep the DJI controller in hand.")}
{note("warn", "WARNING – FLYING.", "Keep the DJI controller in your hands whenever the aircraft flies. Fly under CASA rules and check DJI's no-fly zones.")}
{note("caution", "CAUTION – ENCRYPTION KEY.", "Medical logs on the phone are encrypted with your encryption key. It is never stored; if it is lost, the logs cannot be opened.")}
{note("info", "NOTE.", "The app starts in Night mode (red). Press F2 NIGHT for normal colours.")}
<h3>Battery, RF and regulatory warnings</h3>
{REGULATORY}
""")

M.sec(2, "The app", f"""
<p><b>GrayGuse Terminal Lite {VER}</b> is one Android app with two jobs:</p>
{table(["", "What it does"], [
 ["Field applications", "UAV Cockpit (DJI) and the bridge that lets the terminal fly the aircraft · Maps Offline · Image Analyse · Office · Medical Logs that sync with the terminal"],
 ["Terminal overview", "Tap <b>TERMINAL ONLINE</b> at the top: the terminal's live feed – weather and position, coms (radio type, channel, transcriptions), messages, terminal status and the phones connected right now"],
 ["User data", "After signing in with your GrayGuse user"],
 ["Needs the terminal", "First sign-in, medical sync, the overview, and the bridge for flying from the terminal keyboard"]])}
<div class="two">{img("b4-lite-landing", "GrayGuse Terminal Lite – launcher")}{img("m2-lite-terminal", "Terminal overview – opened from TERMINAL ONLINE")}</div>
{note("info", "NOTE – FT1515 RETIRED.", "The separate FT1515 app is part of Terminal Lite from 26.1.1. Uninstall FT1515 from phones that have it; the administrator removes it in SysFunc › Companion devices.")}
<h3>Requirements</h3>
{ul("Android 10 or later (arm64), landscape use. A phone with a micro-SD slot is useful for map packs.",
    "For flying: a supported DJI aircraft and its controller (section 6.1).",
    "The F-TERMINAL 1515 on the same network: the travel router, the same WLAN, or the phone's hotspot with the terminal connected to it.")}
""")

M.sec(3, "Installing and pairing", f"""
<h3>Install</h3>
{steps("Copy <b>GrayGuse-Terminal-Lite-26.1.1.apk</b> to the phone. It installs over Terminal Lite 1.1.0 and keeps its data.", "Open the file and allow installing from that source when Android asks.", "Open the app. Allow location (Maps, GPS), camera (scanning pairing codes) and, with a DJI controller, the USB accessory.", "Optional: side panel › <b>ALLOW SCREEN LOCK</b>, so ZEROISE can also lock the phone.")}
<h3>Pair with the terminal</h3>
{steps("Terminal: <b>SysFunc Admin › Companion devices › PAIR A PHONE</b>. A QR code appears (one use, 10 minutes).", "Phone: <b>PAIR WITH TERMINAL</b> and scan the code.", "The status bar shows <b>TERMINAL ONLINE</b>. Pairing is kept; the app reconnects by itself (every 15 s while out of reach).")}
{img("b4-companions", "The terminal lists paired phones; REMOVE disconnects a phone for good", "85%")}
""")

M.sec(4, "Signing in", f"""
{img("b4-lite-signin", "Lite sign-in – starts in Night mode", "80%")}
{ul("Use your <b>GrayGuse username and password</b> (the same as on the terminal).",
    "The <b>first sign-in on a phone</b> needs the terminal online – it checks the password. After that, that user can also sign in offline on this phone.",
    "Wrong passwords are counted by the terminal: three wrong attempts end that connection.",
    "SIGN OUT is in the side panel. Signing out also stops the terminal overview on this phone.")}
""")

M.sec(5, "The screen", f"""
{table(["Area", "Description"], [
 ["Status bar (top)", "Local time and ZULU time, date, <b>TERMINAL ONLINE ›</b> / OFFLINE / ISOLATED (tap for the terminal overview), the signed-in user, phone battery."],
 ["Main area", "The current application. Apps keep their state while you switch."],
 ["Side panel (right)", "Settings and controls for the current app. The <b>arrow</b> on the right edge extends or hides it – in UAV Cockpit it starts hidden so the camera picture fills the screen."],
 ["Function bar (bottom)", "The terminal's function keys as large buttons (below)."]])}
<h3>Function bar</h3>
{table(["Button", "Does"], [
 [kbd("F1") + " QUIET", "Black screen and silence; tap to wake"],
 [kbd("F2") + " NIGHT", "Red monochrome screen (default at start)"],
 [kbd("F3") + " ISOLATE", "Cuts the link to the terminal (overview, sync and the UAV bridge); press again to restore"],
 [kbd("F5") + " UAV · " + kbd("F6") + " MAPS · " + kbd("F7") + " IMAGE · " + kbd("F8") + " OFFICE · MEDICAL", "Open the applications"],
 [kbd("F10") + " " + kbd("ZEROISE"), "Hold 3 s, then confirm: signs out, deletes all GrayGuse data on the phone (unsynced logs are lost; pairing removed) and locks the phone if allowed"]])}
{note("info", "NOTE.", "An ordinary Android app cannot switch the phone off. ZEROISE wipes the app's data, closes it and locks the screen instead. Zeroising a phone never affects the terminal.")}
<p>Messages appear at the top in the GrayGuse style (green frame, MSG) with the message tone; warnings in red.</p>
""")

M.sec(6, "Applications", "")

M.sub("s6-1", "6.1 UAV Cockpit", f"""
{img("b4-lite-uav", "UAV Cockpit – the DJI camera picture appears under the display when an aircraft is connected", "90%")}
{steps("Plug the phone into the DJI controller (or run Lite on a DJI RC Plus) and switch on the aircraft.", "Open UAV. The side panel shows the aircraft model when connected (the first start needs internet for DJI registration).", "Fly with the controller's sticks. Large buttons: <b>TAKE OFF</b>, <b>HOLD</b>, <b>RTH</b>, <b>LAND</b>, <b>VIS/IR</b>, <b>DROP ×2</b> (press twice within 2 s). PHOTO / REC / STOP are in the side panel.", "Units: side panel › AVIATION (kt, ft, ft/min) or METRIC (km/h, m, m/s).")}
<h3>Flying from the terminal (bridge)</h3>
{steps("Terminal: UAV Cockpit › <b>CONNECT UAV</b> – a code appears.", "Lite: UAV › side panel › <b>LINK TO TERMINAL</b> and scan it. The status bar shows <b>UAV BRIDGE</b>.", "The terminal now flies with W A S D, arrows, Q/E speed, G camera, R IR and T drop; video and telemetry go to the terminal.", "UNLINK TERMINAL ends it. If the terminal goes quiet for 0.5 s the aircraft hovers; the controller's sticks and pause/RTH button always win.")}
{note("info", "THERMAL MOD AND DROP RIG.", "A thermal camera that is not part of the DJI aircraft is a separate video source. DROP pulses the aircraft's bottom light, which triggers common Mini drop rigs.")}
<h3>Compatible aircraft</h3>
{drones_table()}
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

M.sec(7, "Terminal overview", f"""
<p>Tap <b>TERMINAL ONLINE ›</b> in the status bar (signed in). The terminal feeds the overview live to every signed-in phone at the same time; BACK in the side panel returns to your applications.</p>
{img("m2-lite-terminal", "Terminal overview")}
{table(["Card", "Shows"], [
 ["Weather", "Temperature, wind (direction, speed, gust), pressure, humidity – CURRENT or CACHED with its age, for the terminal's last weather position."],
 ["Position", "The terminal's GNSS fix (grid reference and lat/long) when its receiver is fitted."],
 ["Terminal", "Signed in or out, isolated (F3), terminal battery, UAV connection."],
 ["Coms", "Radio type (UHF/VHF/HF), simulated or USB radio, channel and PTT state. <b>No audio is played on the phone.</b>"],
 ["Connected phones", "Every phone connected to the terminal now, with the signed-in user number; (this phone) marks yours."],
 ["Radio transcriptions", "Each received (RX) and sent (TX) transmission with time, band, channel and the text recognised on the terminal."],
 ["Messages", "Incoming cellular and Signal messages and calls on the terminal; new ones also appear as MSG on the phone."]])}
<p>The overview is shown only while you are signed in and the terminal is reachable; it updates every 2 seconds. Before sign-in, TERMINAL ONLINE only says to sign in.</p>
<h3>Ranges</h3>
{table(["Connection", "Typical range", "Limitations"], [r for r in RANGES if r[0].startswith(("WLAN", "Phone hotspot", "Companion", "DJI", "Bluetooth"))], "trouble")}
""")

M.sec(8, "Troubleshooting", table(["Symptom", "Likely cause", "Remedy"], [
 ["Tapping TERMINAL ONLINE says SIGN IN", "The overview is for signed-in users.", "Sign in first."],
 ["Overview says WAITING FOR THE TERMINAL", "Signed in offline; the terminal checks your password when it is back.", "Wait a few seconds online; if it stays, sign out and in again."],
 ["NOT PAIRED / pairing fails", "Code used or expired, different network.", "New code on the terminal (PAIR A PHONE); same travel router, WLAN or the phone's hotspot as the terminal."],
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
 ["App", "GrayGuse Terminal Lite (au.grayguse.terminallite)"], ["Version", f"{VER} ({MILESTONE})"],
 ["Platform", "Android 10+ (arm64), landscape; Capacitor 8 with GrayGuse native plugins"],
 ["Terminal link", "TLS WebSocket pinned to the terminal certificate from the pairing code; ports 18470–18480 (companion) and 18450–18460 (UAV bridge)"],
 ["Medical encryption", "AES-256-GCM with the user's data key (unwrapped on the phone with scrypt from the encryption key)"],
 ["DJI", "DJI Mobile SDK v5.18: telemetry 5 Hz, virtual stick ±660 at 10 Hz from the terminal, video to the terminal about 4 fps at 640 px"],
 ["Maps", "MapLibre GL 6, PMTiles packs, built-in Australia base map, GeoNames place search"],
 ["Terminal overview", "Live feed every 2 s to signed-in phones; connected-phones list"]]))

M.sec(10, "Legal and contributors", f"""
<p>© 2026 GrayGuse F-Devices. GrayGuse, F-TERMINAL and the GrayGuse chevron are trade marks of GrayGuse F-Devices. GrayGuse is a non-commercial concept and is not for sale. GrayGuse F-Devices is not liable for loss of data or consequential loss to the extent permitted by law (the Australian Consumer Law is not excluded).</p>
<p>Open source: Capacitor (MIT), React (MIT), MapLibre GL JS (BSD-3-Clause), PMTiles (BSD-3-Clause), mgrs (MIT), scrypt-js (MIT), OkHttp (Apache-2.0), Natural Mono (SIL OFL 1.1). Map data © OpenStreetMap contributors (ODbL), Natural Earth; place names GeoNames (CC BY 4.0). DJI Mobile SDK used under DJI's developer terms.</p>
<p class="small">Identifiers, web address and support e-mail are illustrative placeholders.</p>
<h3>Trade marks, logos and attributions</h3>
{logos_html()}
<h3>Contributors</h3>
<div class="contrib">
<div><b>Max Raguse</b><span>Founder, product owner and concept and interface designer.</span></div>
<div><b>Claude</b> (AI model by Anthropic)<span>Software engineering of the apps, the terminal link and this guide, to the founder's specification.</span></div>
</div>
""")

if __name__ == "__main__":
    M.build()
