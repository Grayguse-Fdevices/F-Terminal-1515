#!/usr/bin/env python3
"""GrayGuse F-TERMINAL 1515 Owner's Handbook – GrayGuse 26.1.1, Milestone 2 (Field Tested)."""
from hb_common import *
from m2_common import MILESTONE, REGULATORY, drones_table, logos_html, parts_table, radios_table, ranges_table

VER = "26.1.1"
ISSUE = "Issue 4 · 08 NOV 2026"
M = Manual(
    name="main", cover_title="OWNER'S HANDBOOK", cover_sub="Operation · Troubleshooting · General instructions",
    header_title="F-TERMINAL 1515 · OWNER'S HANDBOOK", version=VER, issue=ISSUE,
    plate=[("MODEL", "F-TERMINAL 1515"), ("SOFTWARE", f"GrayGuse {VER}"), ("S/N", SN), ("ARN", ARN), ("NSN", NSN), ("WEB", WEB)],
    cover_ids=[("S/N", SN), ("ARN", ARN), ("NSN", NSN), ("VERSION", f"GrayGuse {VER}"), ("RELEASE", MILESTONE)],
    back_line=f"Model F-TERMINAL 1515 · S/N {SN} · {ARN} · NSN {NSN}",
    filename="GrayGuse-F-TERMINAL-1515-Owners-Handbook.pdf",
)

# ---------------------------------------------------------------- 1 Safety
M.sec(1, "Important safety and security notices", f"""
<p>Read this handbook before you use your GrayGuse F-TERMINAL 1515. Keep it with the terminal. Notices in this handbook use the following signal words:</p>
{table(["Signal word", "Meaning"], [
 ['<span class="sig warn">WARNING</span>', "A situation that could lead to loss of data, compromise of information or unsafe decisions if it is ignored."],
 ['<span class="sig caution">CAUTION</span>', "A situation that could cause the terminal or a function to behave unexpectedly."],
 ['<span class="sig info">NOTE</span>', "Helpful information."]])}
{note("warn", "WARNING – ZEROISE ERASES THE TERMINAL.", "Holding F10 for 3 seconds and confirming destroys the disk-encryption keys. Every file on the terminal becomes permanently unreadable and the terminal powers off. It cannot be undone; the terminal must then be reinstalled by an authorised technician.")}
{note("warn", "WARNING – PROTECT THE DISK PASSPHRASE.", "The Disk Passphrase unlocks the terminal's encrypted disk at power-on and authorises zeroise from the sign-in screen. Never write it on the terminal or its case. It is separate from your GrayGuse password and encryption key.")}
{note("warn", "WARNING – THREE INCORRECT SIGN-IN ATTEMPTS.", "After three failed sign-ins GrayGuse closes and starts again with a fresh sign-in screen.")}
{note("warn", "WARNING – ENCRYPTION KEYS CANNOT BE RECOVERED.", "Medical logs and shared contacts are encrypted with your encryption key. If every key holder forgets their key, the data is permanently unreadable. GrayGuse never stores or displays keys or passwords.")}
{note("warn", "WARNING – INTERNET BROWSER IS INSECURE DURING OPERATIONS.", "Use it only when the tactical situation permits. Press F3 at any time to isolate the terminal.")}
{note("warn", "WARNING – FLYING AND TRANSMITTING.", "Keep the DJI controller in hand whenever the terminal flies an aircraft, and transmit only with the right licence for the band.")}
{note("caution", "CAUTION – CONNECTED AND SIMULATED EQUIPMENT.", "Radio and UAV work with real equipment when it is connected; without it they run in practice mode, always labelled SIMULATED or NOT CONNECTED. GrayGuse never reports a simulated link as real.")}
{note("info", "NOTE – LOCAL AI.", "Answers from the optional local language model (Lookup › LLM) can be wrong. Use them for reference only, never as the sole basis for a decision.")}
<h3>Battery, RF and regulatory warnings</h3>
{REGULATORY}
<h3>Security markings</h3>
<p>Notes, logs and routes created by GrayGuse carry the marking <b>[SEC=OFFICIAL]</b>. Medical items carry <b>[SEC=OFFICIAL - SENSITIVE MEDICAL DATA]</b>. Handle printed or exported material according to your organisation's rules.</p>
""")

# ---------------------------------------------------------------- 2 About
M.sec(2, "About your terminal", f"""
<p>The GrayGuse F-TERMINAL 1515 is a dedicated field terminal. GrayGuse is its operating environment: the terminal starts straight into GrayGuse and does nothing else. The disk is encrypted; the terminal asks for the <b>Disk Passphrase</b> each time it is switched on.</p>
<h3>The terminal</h3>
{table(["Part", "Description"], [
 ["Computer", "11.6-inch touchscreen laptop (Dell Chromebook 3110 2-in-1 hardware), carried in a hard case. Used as a laptop only – the screen is not folded back."],
 ["Keyboard", "The top row carries the GrayGuse <b>F1–F10</b> key caps (section 6). The touchpad and touchscreen both work."],
 ["Ports", "USB-C (power and peripherals – use a USB-C hub), USB-A, headset socket, micro-SD card slot."],
 ["Software", f"GrayGuse {VER} – {MILESTONE} – on an encrypted Debian Linux system that only an authorised technician can open."],
 ["Function keys", "GrayGuse key caps on the top row (section 6)."]])}
<h3>Application suite</h3>
{table(["Application", "Purpose"], [
 ["Landing page", "Launcher, status, sign-in information"],
 ["UAV Cockpit", "Live video, telemetry and keyboard flight control of DJI aircraft through GrayGuse Terminal Lite"],
 ["Maps Offline + Weather", "Offline maps, NSW satellite imagery, search, POIs, routes, GPS position, weather; built-in map installer (administrator)"],
 ["SatSystem", "Live satellite information: every GNSS satellite the GPS receiver sees; with the optional RTL-SDR also aircraft, ships and weather-satellite pictures"],
 ["Coms", "Radio UHF/VHF/HF with transcription, WLAN, Ethernet, Bluetooth, Cellular (phone link), Signal"],
 ["Image Analyse", "Import, view, annotate, edit and export photos (incl. RAW) and video"],
 ["Lookup", "Local procedures, saved articles, local AI (LLM) from USB"],
 ["Internet Browser", "Basic private browser, max. 10 tabs, no history – <i>insecure during operations</i>"],
 ["Office", "Notes, scientific calculator, stopwatch/countdowns, calendar"],
 ["SysFunc Admin", "Settings, users, colour schemes, F9 key, isolation, power, companion phones, maintenance (administrator)"],
 ["Medical Logs", "Encrypted CASEVAC (9-line + MIST-AT) and minor logs, PDF export, sync with GrayGuse Terminal Lite"],
 ["Companion app (Android)", "GrayGuse Terminal Lite – field apps on the phone and the live terminal overview – section 8"]])}
<h3>Terminal identification</h3>
<p>Your terminal's model, software version, serial number (S/N), asset reference (ARN) and NATO Stock Number (NSN) are on the identification plate opposite the contents. The <b>Terminal ID</b> is shown in SysFunc › Maintenance (administrator). Quote them when you contact your administrator or support.</p>
""")

# ---------------------------------------------------------------- 3 Starting
M.sec(3, "Starting the terminal", f"""
<h3>Power on</h3>
{steps("Connect AC power or the power bank if the battery is low (section 5, Terminal battery).",
       "Open the lid and press the power key (top right of the keyboard).",
       "The terminal asks <b>Please unlock disk</b>. Type the <b>Disk Passphrase</b> and press Enter. A wrong passphrase is asked again.",
       "GrayGuse starts by itself, in <b>Night</b> mode, at the sign-in screen.")}
{note("info", "NOTE.", "The Disk Passphrase is set when the terminal is installed and is held by your administrator. It is a different thing from your GrayGuse password and encryption key.")}
<h3>First start – creating User 1 (administrator)</h3>
<p>On a newly installed terminal GrayGuse asks to create User 1, who holds all rights (administrator). Choose a username (min. 3 characters), a password (min. 6) and a separate <b>encryption key</b> (min. 10, different from the password). Enter each twice. This is normally done by the administrator when the terminal is issued.</p>
{img("m-provision", "First start – User 1 (all rights)")}
<h3>First sign-in as administrator – drive assignment</h3>
<p>Once after installation (and again only after a reinstallation), GrayGuse shows <b>DRIVE ASSIGNMENT – FIRST START</b> to the administrator. Insert the drives the terminal is issued with and give each its job; GrayGuse then shows them everywhere by letter:</p>
{table(["Letter", "Job", "Used by"], [["<b>G:</b>", "AI MODEL", "Lookup › LLM looks for the AI stick here first"], ["<b>D:</b>", "IMAGE ANALYSE", "Image Analyse imports photos and video from here first (camera SD card)"], ["<b>F:</b>", "MAPS", "Map packs, terrain and NSW imagery are kept and downloaded here"]])}
{img("m-drives", "Drive assignment – first start (Night mode)", "85%")}
<h3>First sign-in as administrator – shared contacts</h3>
<p>After the administrator's first sign-in GrayGuse asks to <b>set up shared contacts</b>, the encrypted contacts document used by Coms › Cellular. Enter the administrator's encryption key and confirm. Every user created later gets their own key slot. You can postpone this; it is offered again at the next sign-in.</p>
<h3>Switching off</h3>
<p>SysFunc Admin › System › <b>SHUT DOWN PC</b> (press twice to confirm). Closing the lid puts the terminal to sleep; opening it wakes it at the same screen. If GrayGuse ever stops responding, hold the power key for 10 seconds.</p>
""")

# ---------------------------------------------------------------- 4 Sign in
M.sec(4, "Signing in and out", f"""
{img("m-signin", "Sign-in screen", "80%")}
<p>Type your username and password and press <b>Enter</b>. Your username is visible while you type; the password never is. After sign-in GrayGuse never shows your username or password again – the status bar shows only <b>Signed in: User n</b>.</p>
{table(["Message", "Meaning", "Action"], [
 ["USER NOT FOUND", "No user with that name exists.", "Check the spelling. Usernames are not case-sensitive."],
 ["INCORRECT PASSWORD", "The user exists but the password is wrong.", "Re-enter carefully. Watch the attempts remaining."],
 ["n ATTEMPTS REMAINING", "Failed attempts are counted.", "After the third failure GrayGuse closes and restarts with the counter reset."]])}
{img("m-signin-error", "A failed attempt with the attempts counter", "80%")}
<h3>Night mode at start</h3>
<p>GrayGuse always starts in <b>Night</b> mode (red monochrome, dimmed, quiet). Press {kbd("F2")} to switch to normal colours.</p>
<h3>Signing out</h3>
<p>Press {kbd("F10")} once. A confirmation appears: press {kbd("F10")} again to sign out, or <b>ESC</b> to cancel. Signing out closes every application, locks Medical Logs and contacts, clears the browser and restores the default colour scheme.</p>
{img("m-f10-signout", "F10 – sign-out confirmation", "80%")}
<h3>Your time zone</h3>
<p>The terminal runs on Australia/Sydney time. If you work in another time zone, ask your administrator: it can be set for your user number, and the clock changes when you sign in.</p>
""")

# ---------------------------------------------------------------- 5 Interface
M.sec(5, "The GrayGuse interface", f"""
{img("m-landing", "Landing page after sign-in (normal colours)")}
<h3>Layout</h3>
{table(["Area", "Description"], [
 ["Status bar (top)", "Local time (e.g. <b>2105 hrs (+11 UTC)</b>) above ZULU time, date, the pinned Office timer, sign-in state, and indicators for volume, WLAN, Bluetooth, battery % and runtime. Level icons show 1–3 bars (≤33 / ≤66 / >66 %)."],
 ["Primary task display (centre)", "The working area of the current application. After BACK the last application stays here until you launch another one."],
 ["Right panel", "On the landing page: the application launcher. In an application: BACK, context controls and lists."],
 ["Bottom panel", "Short instructions for the current screen."]])}
<h3>Touch and keyboard</h3>
<p>Everything can be done with the touchscreen, the touchpad or the keyboard. Tap where you would click. Drag a map or photo with one finger; pinch to zoom.</p>
<h3>Launcher</h3>
<p>Tap an application name in the right panel or use its function key. Medical Logs is shown in red. Applications keep their state while you switch: text you typed, selections, map position, timers and the selected radio channel are all still there when you come back.</p>
<h3>Messages</h3>
{table(["Appearance", "Type"], [
 ["Black box, green outline and label, magenta text", "Information (e.g. EXPORTED, IMPORTED)"],
 ["Same, starting <b>MSG -</b>", "Incoming message or call: <b>MSG - CELLULAR MSG: (sender)</b>, <b>MSG - INCOMING CALL CELL: (sender)</b>, <b>MSG - SIGNAL APP MSG: (sender)</b>, <b>MSG - SIGNAL APP CALL: (sender)</b>"],
 ["Red", "Warning or error (e.g. COMS KILLED, IMPORT FAILED)"]])}
{img("b4-messages", "Incoming messages and calls, shown wherever you are in GrayGuse", "85%")}
<h3>Tones</h3>
<p>The built-in speaker uses four tones: <b>input</b> (key/confirm), <b>alert</b> (attention, also every warning message), <b>error</b>, and the <b>message</b> tone – a short rising two-note chirp played with every information message and incoming MSG. If an error happens while you hold a key – for example holding F4 with no channel selected – the error tone sounds for as long as you hold the key.</p>
<h3>Countdown alerts</h3>
<p>When an Office countdown ends, a message with an <b>ACK</b> button appears and the alert tone repeats every 2 seconds until you press ACK (silent in Night and Quiet). A countdown pinned to the banner flashes red/black.</p>
{img("b3-countdown-alert", "Office timer pinned to the banner", "85%")}
<h3>USB drives and SD cards</h3>
<p>Plug in a USB drive or insert a micro-SD card: it appears within a few seconds wherever GrayGuse offers drives (file lists, Image Analyse, Maps). Before you pull it out, open it in a file list and press <b>EJECT</b>; wait for <b>SAFE TO REMOVE</b>.</p>
<h3>Terminal battery</h3>
{table(["Battery", "What happens"], [
 ["25 %, 15 %, 10 %", "Warning: TERMINAL BATTERY LOW – connect AC power."],
 ["5 %", "<b>TERMINAL BATTERY CRITICAL - SLEEPING</b> with a 15-second countdown, then the terminal sleeps. <b>SLEEP NOW</b> sleeps at once; <b>CANCEL</b> keeps the terminal awake (asked again every 5 minutes on battery)."],
 ["5 % while flying or in Medical Logs", "No sleep – a red message asks you to connect power now."]])}
{note("caution", "CAUTION.", "The 5 % warning is your cue to plug the terminal in (AC or the 65 W power bank) and carry on working. If you keep working on battery, work may not be saved.")}
{img("b4-battery-critical", "Battery critical – sleep countdown", "80%")}
""")

# ---------------------------------------------------------------- 6 F keys
fk = [
 ["Quiet", "F1", "Toggles screen and speakers off and on. The screen goes black and GrayGuse mutes. While Quiet is on only F1, F3 and F10 act. A connected UAV is told to HOLD position."],
 ["Night", "F2", "Red monochrome filter; brightness to 50 % and volume to 20 % unless already lower; ‘HEADPHONES RECOMMENDED’ for 2 s. GrayGuse starts in Night mode."],
 ["Isolate", "F3", "WLAN, Ethernet and Bluetooth off; phone link, Signal, browser, UAV link, USB radio, companion phones, map downloads and every GrayGuse link stopped. Press again to restore exactly the previous state. A UAV follows its own link-loss setting (normally hover, then return home). SatSystem keeps receiving (receive only)."],
 ["PTT", "F4", "Hold to talk on the selected channel. ‘PTT WAIT’ for 0.5 s, then transmit; 0.3 s tail after release. Needs a channel selected in Coms (otherwise the error tone holds)."],
 ["UAV Cockpit", "F5", "Jumps to UAV Cockpit; continues from its previous state. Flight keys in 7.1."],
 ["Maps Offline", "F6", "Jumps to Maps; continues from its previous state."],
 ["Lookup", "F7", "Jumps to Lookup; continues from its previous state."],
 ["Office", "F8", "Jumps to Office; continues from its previous state."],
 ["User key", "F9", "Your own action: open an application, toggle Night or toggle Quiet. Assign it in SysFunc › F9 key."],
 ["Sign out / Zeroise", "F10", "<b>Press:</b> sign out (press again to confirm). <b>Hold 3 s:</b> zeroise screen with a fast siren and flashing red label; press F10 or CONFIRM to erase the terminal, ESC to cancel. From the sign-in screen, zeroise asks for the <b>Disk Passphrase</b>."],
]
M.sec(6, "Function keys", f"""
<p>The top row of the keyboard carries the GrayGuse function-key caps below (they replace the computer maker's symbols). The keys work everywhere in GrayGuse, including inside text fields and browser tabs. Only F9 can be given another action.</p>
<div class="fkeyrow">{"".join(fcap(k) for k in ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10"])}</div>
{table(["Function", "Key", "What it does"], [[a, fcap(k, 9), d] for a, k, d in fk], "fkeys")}
<p class="small">Jumping between applications pauses the one you leave and holds its state; jumping back continues it. Connections are held but not altered. Holding the Search (launcher) key with a top-row key gives the computer's own function (for example Search + F9 = volume up).</p>
<h3>Zeroise</h3>
{steps("Hold " + kbd("F10") + " for 3 seconds. The siren sounds and <b>ZEROISE – ERASE THIS TERMINAL</b> flashes (the siren is silent in Night, Quiet or when muted).",
       "Signed in: press " + kbd("F10") + " again or <b>CONFIRM</b>. On the sign-in screen: type the <b>Disk Passphrase</b> and press Enter or CONFIRM.",
       "The terminal shows <b>ZEROISED</b> and powers off. Its disk can never be read again.",
       "Hand the terminal to an authorised technician for reinstallation.")}
<p>To stop, press <b>ESC</b> or CANCEL before confirming. Three wrong Disk Passphrases lock zeroise from the sign-in screen for 5 minutes (sign in and use F10 instead).</p>
<div class="two">{img("m-f10-zeroise", "F10 held 3 s – zeroise confirmation (signed in)")}{img("m-zeroise-signin", "Zeroise from the sign-in screen – Disk Passphrase")}</div>
<div class="two">{img("m-quiet", "F1 Quiet – screen black")}{img("m-f3-killed", "F3 – terminal isolated")}</div>
""")

M.sec(7, "Using the applications", "")

M.sub("s7-1", "7.1 UAV Cockpit", f"""
{img("b4-uav-flying", "Flying from the terminal: live video and display, the key legend at the bottom (pressed keys light up)")}
<p>The terminal flies DJI aircraft through <b>GrayGuse Terminal Lite</b> on the phone or DJI controller connected to the aircraft (the "bridge"). The terminal turns your keys into readable commands (for example "FWD + RIGHT · ALT UP · 40 %"); the bridge turns them into DJI stick commands and sends video and telemetry back.</p>
<h3>Connecting</h3>
{steps("Set up the aircraft, DJI controller and GrayGuse Terminal Lite (section 9). Phone and terminal must be on the same network – the travel router, WLAN or the phone's hotspot.",
       "Terminal: <b>UAV Cockpit › CONNECT UAV</b>. A pairing code (QR) appears in the right panel.",
       "Phone: <b>GrayGuse Lite › UAV › LINK TO TERMINAL</b> and scan the code. The status shows the aircraft model; video and the display come alive.",
       "Switch <b>KEYBOARD CONTROL: ON</b> in the right panel. Keys only act while UAV Cockpit is on screen and keyboard control is on.")}
{img("b4-uav-pairing", "CONNECT UAV – pairing code for the phone bridge", "80%")}
<h3>Flight keys</h3>
{table(["Key", "Arrows in FLIGHT mode", "Arrows in CAMERA mode (after G)"], [
 [kbd("W") + " " + kbd("A") + " " + kbd("S") + " " + kbd("D"), "Forward · left · back · right (hold to move, release to hover)", "Same"],
 [kbd("↑") + " " + kbd("↓"), "Altitude up · down", "Camera tilt up · down"],
 [kbd("←") + " " + kbd("→"), "Rotate (yaw) left · right", "Camera pan left · right"],
 [kbd("Q") + " " + kbd("E"), "Speed limit +10 % · −10 % (0–100 %, starts at 30 %)", "Same"],
 [kbd("G"), "Switch the arrow keys between flight and camera", "Same"],
 [kbd("R"), "Camera: visible light ↔ IR (thermal)", "Same"],
 [kbd("T"), "Payload drop – press <b>twice within 2 s</b> (first press shows DROP ARMED)", "Same"]], "keys")}
<p>The bottom panel always shows these keys as key caps; held keys light up red. The command line in the display shows what is being sent. Everything released = hover.</p>
<h3>Compatible aircraft</h3>
{drones_table()}
<h3>Buttons and units</h3>
<p><b>TAKE OFF</b> (asks for confirmation), <b>HOLD</b>, <b>RTH</b> (return to home), <b>LAND</b> (asks for confirmation), <b>PHOTO</b>, <b>DISCONNECT</b>. Right panel › Units: <b>AVIATION</b> (kt, ft, ft/min, hPa) or <b>METRIC</b> (km/h, m, m/s, hPa).</p>
{img("b4-uav-metric-ir", "Metric units, IR camera selected", "80%")}
<h3>Safety</h3>
{ul("The DJI controller always has priority: moving its sticks or pressing its pause/RTH button overrides the terminal.",
    "If the terminal stops sending (link lost, F3, GrayGuse closed), the bridge makes the aircraft hover within 0.5 s; if the link to the controller is lost, the aircraft does what its DJI failsafe setting says (normally return home).",
    "<b>F1 Quiet</b> sends HOLD. <b>F3</b> cuts the link.",
    "A practice bridge is always labelled <b>SIMULATED BRIDGE – NOT A REAL AIRCRAFT</b>.",
    "Fly within CASA rules (section 14). Check DJI's no-fly zones before flight. Try new set-ups in an open area at low height first.")}
""")

M.sub("s7-2", "7.2 Maps Offline + Weather", f"""
{img("m-maps-home", "Maps home")}
<p>Maps works without internet. It uses the built-in base map, the street map pack, terrain and the NSW satellite imagery pack installed on the terminal or on a USB drive.</p>
<h3>Explore and POIs</h3>
{ul("Drag to pan, scroll or pinch to zoom. The readout shows the grid reference (MGRS) and latitude/longitude under the map centre.",
    "<b>Tap the map to add a point of interest (POI).</b> Name it and press SAVE. Its elevation is added from terrain data.",
    "The <b>grid</b> button cycles GR (MGRS) rulers, LAT/LONG rulers and OFF. Grid lines are grey; ruler numbers are slanted so they never overlap. The grid follows the UTM zone at the map centre.",
    "<b>Search</b>: a place name (any place in Australia with about 1,000 people or more), a latitude/longitude (-28.82, 153.40 or 28°49'05\"S 153°23'49\"E) or a grid reference (full 56J NP 04739 06837, or short 047 068). Press Enter: the map flies there and a red pin marks it.",
    "Tap the <b>compass rose</b> to face north again.",
    "Base and hybrid buttons switch between satellite imagery and the street map and overlay labels.")}
{img("b4-map-search", "Search result (Wollongbar) with the grey grid and slanted ruler numbers")}
<h3>GPS position</h3>
<p>With the USB GPS receiver plugged into the hub, Maps shows your position, its grid reference and the number of satellites. The first fix needs open sky and can take a few minutes. Without a fix Maps says <b>NO FIX YET</b>; without the receiver, <b>NO USB GPS RECEIVER FOUND</b>.</p>
<h3>Routes</h3>
{img("b3-maps-route", "A route with stops, leg speed, totals and the elevation profile")}
{steps("Open <b>Routes</b> and press <b>NEW ROUTE</b>.",
       "Tap the map to add waypoints, then tap the route-mode button again to stop adding.",
       "Choose the movement type (walk, run, camo, vehicle) – it sets the default speed.",
       "<b>Right-click (two-finger tap) a waypoint</b> to rename it or add a <b>stop</b> (minutes). <b>Right-click a leg</b> to set its speed.",
       "Read the table: distance, true and magnetic headings (and mils), ETA per leg. Totals show duration (including stops), gain and descent.",
       "Press <b>SAVE</b>. Routes are stored in GRAYGUSE PC › NAV › routes.")}
<h3>Weather and units</h3>
<p>When online, weather comes from Open-Meteo and is labelled <b>CURRENT</b>. Offline, the last result is shown labelled <b>CACHED</b> with its age. SysFunc › Units switches between metric and imperial; UAV Cockpit has its own unit setting.</p>
<h3>Map packs and satellite imagery</h3>
<p>Maps reads map packs from GRAYGUSE PC and from the <b>GRAYGUSE-MAPS</b> folder of any inserted drive – normally the <b>F: MAPS</b> SSD. <b>Maps › Map packs</b> shows what is installed. The <b>administrator</b> installs new maps there with the built-in map installer: street map and terrain for an area (NSW + QLD, a state, all of Australia, or the current map view) and the NSW aerial imagery, saved to the F: MAPS drive. Downloads need internet and can take hours; F3 stops them and DOWNLOAD / RESUME continues. A drive prepared on another GrayGuse (for example the Windows Test Environment on a fast connection) works by plugging it in.</p>
{img("m-map-packs", "Maps › Map packs – the administrator's map installer")}
""")

M.sub("s7-3", "7.3 SatSystem", f"""
<p>SatSystem shows the satellite information the terminal's receivers pick up, live. It only receives – it never transmits.</p>
<h3>GNSS satellites (USB GPS receiver)</h3>
{img("m-satsystem", "SatSystem – GNSS satellites: sky plot, constellations, signal strengths and fix")}
{ul("<b>Sky plot:</b> every satellite in view by direction (N at the top) and height (centre = overhead). Filled = used in the fix; faded = no signal.",
    "<b>Constellations:</b> GPS (blue), GLONASS (red), Galileo (yellow), BeiDou (purple), QZSS (green), SBAS (grey) – used / in view.",
    "<b>Fix:</b> NO FIX, 2D or 3D; PDOP · HDOP · VDOP (smaller is better – under 2 is good); UTC time from the satellites; position (GR and lat/long), altitude, speed and course.",
    "<b>Table:</b> system, PRN (satellite number), elevation, azimuth, signal (dB-Hz: green ≥ 35 good, yellow ≥ 25 fair, red weak) and whether it is used.",
    "Without the receiver SatSystem says <b>NO GNSS RECEIVER</b>. Satellites need open sky – see the ranges table in section 9.")}
<h3>Optional RTL-SDR receiver</h3>
<p>With the optional <b>RTL-SDR</b> peripheral and its antenna, SatSystem can also receive (one at a time):</p>
{table(["Tab", "Receives", "Shows"], [
 ["Aircraft (SDR)", "ADS-B, 1090 MHz", "ICAO address, flight, altitude, speed, track, range and bearing from your position"],
 ["Ships (SDR)", "AIS, 161.975 / 162.025 MHz", "MMSI, name, speed, course, range and bearing"],
 ["Weather satellites (SDR)", "Meteor-M LRPT, 137.9 MHz", "Next passes (rise, set, maximum elevation, directions) and the received pictures; RECORD NEXT PASS starts and stops by itself"]])}
{img("m-satsystem-sdr", "SatSystem – aircraft tab (optional RTL-SDR not connected)", "85%")}
<p>Press <b>START RECEIVING</b> (or RECORD NOW / RECORD NEXT PASS); <b>STOP</b> ends it. Weather-satellite passes need current orbit data: <b>UPDATE ORBIT DATA (ONLINE)</b> about once a week. Pictures are saved in GRAYGUSE PC › photos › satellite. If a tab says <b>DECODER NOT INSTALLED</b>, ask the technician. Without the RTL-SDR, GNSS keeps working.</p>
""")

M.sub("s7-4", "7.4 Coms", f"""
<div class="two">{img("m-coms-select", "Coms – radio type")}{img("b2-coms-uhf", "UHF tuner with push to talk (Night mode)")}</div>
<p>The right panel lists the connections: <b>Radio UHF/VHF/HF, WLAN, Cellular, Ethernet, Bluetooth, Signal messaging</b>.</p>
<h3>Radio</h3>
{ul("Choose UHF (CH1–80), VHF (by MHz) or HF (free kHz and marine presets). Emergency channels are shown in red.",
    "Hold <b>PUSH TO TALK</b> or {0}. The panel shows ‘PTT WAIT’ for 0.5 s, then transmit; a 0.3 s tail follows release.".format(kbd("F4")),
    "Without a radio connected the radio is <b>SIMULATED – NO TX</b>. With the radio cable connected the title shows <b>USB RADIO – LIVE</b>.",
    "Morse: type text, send it (sidetone 700 Hz), and translate received Morse.",
    "EXPORT / UPDATE NOTE saves the transcript as an Office note named BAND-TOKEN-DATE-TIME-USERn.")}
<h3>Connecting the handheld radio</h3>
{img("b4-radio-usb", "USB radio live: interface settings on the right; each transmission is transcribed")}
<p>The handheld (for example a Baofeng) connects with the <b>AIOC</b> cable (All-In-One-Cable, Kenwood K1 plug into the radio, USB-C into the hub). In <b>Coms › UHF/VHF/HF › right panel › Radio interface</b>:</p>
{steps("Choose <b>USB RADIO</b>.",
       "Under <b>Radio audio IN</b> and <b>Radio audio OUT</b> pick the AIOC (“All-In-One-Cable”).",
       "<b>PTT</b>: <b>AIOC cable (DTR)</b>. (Choose <i>Digirig / USB-serial (RTS)</i> only for a Digirig-type interface.)",
       "Press <b>CONNECT</b>. The status shows <b>AUDIO OK · PTT OK</b>. PTT N/A means the cable's control port was not found – reconnect it.",
       "Set the <b>squelch</b> so the meter stays grey when nobody talks and turns green when a transmission arrives.",
       "Set the radio's channel <b>on the radio itself</b>; VOX off; volume about half.")}
<p><b>Receiving:</b> above the squelch the transmission is recorded; when it stops it is <b>transcribed on this terminal</b> and appears in green as RX with time, channel and text. <b>Play received audio</b> also plays it through the speakers or headset.<br>
<b>Transmitting:</b> F4 / PUSH TO TALK keys the radio and sends your microphone to it; your transmission is transcribed too (red, TX). Transcription is built in (English) and works offline; it takes a few seconds per transmission.</p>
<h3>Compatible radios (AIOC, Kenwood K1)</h3>
{radios_table()}
{note("warn", "WARNING – LICENSING.", "Transmitting needs the right licence for the band (section 1). Many Baofeng handhelds are not approved for UHF CB in Australia, and the amateur bands need an amateur licence.")}
<h3>WLAN</h3>
{img("m-coms-wlan", "WLAN manager")}
<p>Scan, connect (with password), switch, disconnect, forget networks and view details of the connected network. Saved networks are kept by the terminal's system, not inside GrayGuse. The travel router gives the terminal and phones a private network in the field.</p>
<h3>Ethernet</h3>
<p>Plug a cable into the hub's Ethernet port. Shows adapter details and live upload/download speed. With no cable: <b>NO ETHERNET CONNECTION – WLAN ACTIVE</b>.</p>
<h3>Bluetooth</h3>
<p>Lists paired and nearby devices. RESCAN (about 8 seconds), PAIR and FORGET. Devices that need a PIN code cannot be paired from GrayGuse – ask your administrator.</p>
<h3>Cellular (phone link)</h3>
{img("b3-cellular", "Cellular – phone link, dialler and shared contacts")}
{steps("Install <b>KDE Connect</b> on the Android phone and connect it to the same network as the terminal.",
       "In Coms › Cellular turn <b>PHONE LINK</b> on.",
       "Pair from GrayGuse and accept on the phone (or the other way round).",
       "CALL hands the number to the phone, which places the call. SEND SMS sends a text; conversations can be read.",
       "Contacts live in the shared encrypted contacts document. Open it with your own encryption key.")}
<h3>Signal messaging</h3>
<p>Available when your administrator has installed signal-cli. Press LINK and scan the QR code on the phone (<i>Signal › Settings › Linked devices</i>). Elect up to <b>5 chats</b>. Messages are not saved to disk. Signal calls are announced but must be answered on the phone.</p>
<h3>Incoming messages and calls</h3>
<p>Wherever you are, new texts and calls appear as <b>MSG - CELLULAR MSG: (sender)</b>, <b>MSG - INCOMING CALL CELL: (sender)</b>, <b>MSG - SIGNAL APP MSG: (sender)</b> or <b>MSG - SIGNAL APP CALL: (sender)</b>, with the message tone.</p>
""")

M.sub("s7-5", "7.5 Image Analyse", f"""
{img("m-image-home", "Image Analyse home")}
<h3>Import image</h3>
{steps("Insert an SD card or USB drive. It appears automatically; with none inserted GrayGuse shows <b>NO REMOVABLE MEDIA FOUND</b>.",
       "Select the drive and tick the photos and videos you want.",
       "Press <b>IMPORT TO LOCAL DRIVE</b> (photos → GRAYGUSE PC › photos, videos → videos) or <b>EDIT FIRST</b>.",
       "EDIT FIRST opens the selected photos one after another. Edit, then press <b>COMPLETE</b> to save to photos › edited and open the next, or <b>SAVE ALL TO LOCAL DRIVE</b>.")}
{img("image-queue", "Edit queue (photo 2 of 3)")}
<h3>Editing</h3>
<p>Rotate, flip, crop, exposure (EV), brightness, contrast and saturation. Export as JPEG, PNG or WEBP. The original is never changed.</p>
<h3>Preview and annotate</h3>
{img("image-annotate", "Annotated photo: dots, a named line and a Shift-click chain (Night mode)")}
{table(["Action", "Result"], [
 ["Mouse wheel / pinch", "Zoom in and out"], ["Drag", "Pan"], ["Click / tap", "Add a dot with a label (P1, P2 …)"],
 ["Hold Shift + click, click, click …", "Chain dots joined by lines; releasing Shift ends the line"],
 ["Right-click a dot or line", "Name it or delete it"], ["EXPORT ANNOTATED", "Saves a copy with the marks drawn on in photos › edited"]])}
<p>Annotations are saved beside the photo as <b>NAME.ggann.json</b> and reappear when the photo is opened again. RAW files open through the camera's embedded preview. Video: MP4 (H.264) and WebM.</p>
""")

M.sub("s7-6", "7.6 Lookup", f"""
{img("m-lookup", "Lookup")}
{ul("<b>Local Files</b> – procedures and reference material in GRAYGUSE PC (procedures, survival, RATEL, use grayguse). Search by name.",
    "<b>Saved Articles</b> – PDFs in GRAYGUSE PC › articles.",
    "<b>LLM</b> – a small local AI model that runs from its own USB stick. Nothing of it is stored on the terminal.")}
<h3>Using the AI USB stick</h3>
<p>Insert the AI stick (prepared by your administrator), open Lookup › LLM, choose the model and press START. Loading takes 1–2 minutes; replies arrive a few words per second. Press <b>STOP RUNTIME</b> before removing the stick. The model runs on this terminal only and never goes online.</p>
""")

M.sub("s7-7", "7.7 Internet Browser", f"""
<div class="two">{img("b4-browser-start", "Start page: the flashing red disclaimer and the search box")}{img("browser-insecure", "Insecure (http) page warning")}</div>
<p>The start page shows the globe, the flashing red disclaimer <b>INSECURE DURING OPS – NOT FOR OPERATIONAL USE</b> and a box to <b>search by phrase or URL</b>.</p>
{ul("Searches go to <b>DuckDuckGo Lite</b>, a text-only search engine without trackers.",
    "Up to <b>10 tabs</b>. Links that open a new tab do so inside GrayGuse; scripted pop-ups are blocked.",
    "http:// pages show a red <b>NOT SECURE</b> warning. Camera, microphone, location, notifications and pop-ups are always blocked.",
    "Downloads go to GRAYGUSE PC › downloads and are never opened automatically.",
    "<b>KILL ALL CONNECTIONS (F3)</b> isolates the terminal. <b>CLOSE BROWSER</b> closes all tabs and wipes cookies, cache and logins.",
    "No history is kept; session data is wiped at sign-out and restart.")}
{note("warn", "WARNING.", "The browser is unsuitable for operational use. It is a convenience for administrative tasks only.")}
""")

M.sub("s7-8", "7.8 Office", f"""
{img("m-office", "Office")}
{table(["Tool", "Use"], [
 ["Notes", "Text notes with [SEC=OFFICIAL] marking, saved in GRAYGUSE PC › office › notes."],
 ["Calculator", "Scientific calculator; save and name calculations."],
 ["Time", "Named stopwatches and countdowns. TO BANNER pins one to the status bar; RECORD stores split times. Timers keep running while you use other applications."],
 ["Calendar", "Five years back and forward; add entries per day."]])}
""")

M.sub("s7-9", "7.9 SysFunc Admin", f"""
{img("m-sysfunc-system", "SysFunc Admin – System")}
{table(["Section", "Settings"], [
 ["System", "Volume, mute, brightness, Night, WLAN and Bluetooth radios, ISOLATE PC (F3), date and time zone, SHUT DOWN PC / RESTART PC / RESTART GRAYGUSE (each asks for confirmation)."],
 ["Colour scheme", "Pick background and text/accent colours. Contrast must be at least 7:1. Saved per user and restored at sign-in; the default returns at sign-out."],
 ["Units", "Metric or imperial."],
 ["F9 key", "Choose what F9 does for you."],
 ["Users", "Administrator only: create users – up to <b>5 users including the administrator</b>. New users receive their own key slot for shared contacts."],
 ["Companion devices", "Pair phones running GrayGuse Terminal Lite (PAIR A PHONE shows a one-time QR code, valid 10 minutes), see which are online, REMOVE a phone. See section 8."],
 ["Maintenance", "Administrator only: Terminal ID, updates from USB, user time zones and the technician's console. Described in the Administration and Technician's Manual."],
 ["System info", f"Version (GrayGuse F-TERMINAL 1515 {VER} – {MILESTONE}), system, processor, memory, uptime, storage and the state of each hardware adapter."]])}
<div class="two">{img("b3-scheme", "Colour scheme editor")}{img("b4-companions", "Companion devices – paired phones")}</div>
""")

M.sub("s7-10", "7.10 Medical Logs", f"""
{img("m-medical-locked", "Medical Logs – locked")}
<p>Medical Logs opens only with your <b>encryption key</b>, every time. It locks again when you leave the application, after 10 minutes idle and at sign-out. Each user sees only their own logs.</p>
{ul("<b>CASEVAC</b>: 9-line request (lines 1–9) plus mechanism, injuries, signs and treatment (MIST-AT).",
    "<b>Minor</b>: patient, date-time group, complaint, vitals, treatment, notes.",
    "<b>EXPORT PDF</b> creates an unencrypted PDF in medical › exports with [SEC=OFFICIAL - SENSITIVE MEDICAL DATA] on every page. Delete exports when no longer needed.",
    "<b>Med Info</b>: reference PDFs placed in medical › Med Info.")}
{note("warn", "WARNING.", "Medical Logs is not a certified medical-record system.")}
""")

# ---------------------------------------------------------------- 8 Companion apps
M.sec(8, "Companion app: GrayGuse Terminal Lite", f"""
<p><b>GrayGuse Terminal Lite {VER}</b> is the Android app that works with your F-TERMINAL 1515 over the local network (travel router, WLAN or the phone's hotspot); the link is encrypted and pinned to your terminal. Full instructions are in the separate <b>GrayGuse Terminal Lite User Guide</b>.</p>
{ul("Field apps on the phone: UAV Cockpit (DJI) and the <b>bridge</b> that lets the terminal fly the aircraft (7.1); Maps Offline; Image Analyse; Office; Medical Logs that <b>sync</b> with the terminal for the same user.",
    "<b>Terminal overview:</b> tap <b>TERMINAL ONLINE</b> in the phone's status bar for the terminal's live feed – weather and position, coms (radio type, channel, transcriptions – no audio), incoming messages, battery, UAV status and the <b>phones connected right now</b>. It is fed to every signed-in phone at the same time.",
    "The separate FT1515 app is retired – its overview is now inside Lite. Uninstall FT1515 from phones that have it and remove it in SysFunc › Companion devices.")}
<div class="two">{img("b4-lite-landing", "GrayGuse Terminal Lite")}{img("m2-lite-terminal", "Terminal overview – opened from TERMINAL ONLINE")}</div>
<h3>Pairing a phone</h3>
{steps("Install the app on the phone (section 9).",
       "Terminal: <b>SysFunc Admin › Companion devices › PAIR A PHONE</b>. A one-time code (QR) appears; it expires after 10 minutes.",
       "Phone: <b>PAIR WITH TERMINAL</b> and scan the code.",
       "The phone appears in the list as ONLINE. It reconnects by itself whenever both are on the same network.")}
<h3>Signing in and syncing Medical Logs</h3>
{ul("Sign in on Lite with your <b>GrayGuse username and password</b>. The first sign-in must be while the terminal is reachable; afterwards you can sign in offline on that phone (the overview starts when the terminal is back).",
    "Medical Logs on the phone opens with your <b>encryption key</b>, like on the terminal.",
    "Press <b>SYNC WITH TERMINAL</b>: logs missing on either side are copied and the newer copy of a changed log wins. Each user only ever sees their own logs.",
    "Remove a lost phone in SysFunc › Companion devices › REMOVE. ZEROISE on the phone (hold F10 ZEROISE) wipes everything GrayGuse holds on it.")}
{note("info", "NOTE.", "F3 on the terminal disconnects all phones. Signing out on the terminal ends the phones' user sessions and their overview.")}
""")

# ---------------------------------------------------------------- 9 Peripherals
M.sec(9, "Peripherals, ranges and setting up", f"""
<p>Everything that works with the terminal from outside, step by step. Items marked <b>(administrator)</b> are done by your administrator or technician.</p>
<h3>Peripherals</h3>
{table(["Item", "Connects to", "Use"], [
 ["USB-C hub with power delivery (PD)", "Terminal USB-C", "Power in, plus USB-A ports, Ethernet and card reader for the other items"],
 ["65 W USB-C power bank", "Hub PD input", "Field power; keeps the terminal charged while working"],
 ["AIOC cable (Kenwood K1)", "Hub USB / radio speaker-mic socket", "Radio audio and PTT"],
 ["Headset with U-94 PTT and aux-NATO downlead", "Radio side of the AIOC set-up / headset socket", "Hands-free voice on the radio"],
 ["USB GPS receiver (u-blox)", "Hub USB-A", "Position in Maps"],
 ["Travel router (GL.iNet)", "WLAN / Ethernet", "Private network for the terminal and phones"],
 ["micro-SD card (D:)", "Hub card slot", "Photos and video from the camera"],
 ["USB SSD (F:)", "Hub USB-C/USB-A", "Map packs, terrain and NSW imagery"],
 ["AI USB stick (G:)", "Hub USB-A", "Local AI for Lookup – model chosen by the technician"],
 ["<b>RTL-SDR receiver + antenna (optional)</b>", "Hub USB-A; antenna outside the case", "SatSystem aircraft, ships, weather-satellite pictures"]])}
<p class="small">Exact models and order numbers are listed in the Administration and Technician's Manual.</p>
<h3>Connection ranges and limitations</h3>
{ranges_table()}
<h3>Radio (AIOC)</h3>
{steps("Plug the AIOC's K1 plug firmly into the radio's speaker/mic socket and its USB-C into the hub.",
       "Radio: VOX off, volume about half, the channel you want.",
       "Coms › Radio interface › USB RADIO › audio IN/OUT = All-In-One-Cable, PTT = AIOC cable (DTR) › CONNECT.",
       "Do a radio check with another station; adjust squelch and the radio's volume.")}
<h3>GPS receiver</h3>
<p>Plug it into the hub before or after start; GrayGuse finds it by itself. Place it with a view of the sky (on the case lid, not inside). SatSystem shows its satellites.</p>
<h3>RTL-SDR receiver (optional)</h3>
<p>Plug the RTL-SDR into the hub and its antenna outside the case, as high and clear as possible: about 14 cm per arm for 1090 MHz, 46 cm for 162 MHz (vertical), 53 cm arms in a 120° V, horizontal, for 137 MHz weather satellites. The decoders are installed by the technician.</p>
<h3>Travel router</h3>
{steps("Switch the router on and connect the terminal in Coms › WLAN (or with a cable to the hub).",
       "Connect the phones running GrayGuse Terminal Lite to the same router.",
       "For internet, connect the router to a hotspot or SIM – the terminal and phones stay on the router's private network.")}
<h3>Phone link (Cellular) – KDE Connect</h3>
{steps("On the Android phone install <b>KDE Connect</b> (Google Play or F-Droid).", "Connect phone and terminal to the same network.", "Coms › Cellular › PHONE LINK on.", "Pair from either side and accept on the other. Grant KDE Connect SMS and phone permissions on the phone.")}
<h3>DJI aircraft (UAV Cockpit and GrayGuse Lite)</h3>
{table(["You need", "Notes"], [
 ["A DJI aircraft supported by DJI Mobile SDK v5", "See the compatible aircraft in 7.1."],
 ["Its DJI remote controller", "A standard controller with the phone plugged in by USB, or a DJI RC Plus running GrayGuse Lite."],
 ["An Android phone (Android 10 or later)", "With GrayGuse Terminal Lite installed."]])}
{steps("Update the aircraft and controller firmware with DJI's own app and fly once with it (activation, compass calibration, no-fly-zone database).",
       "Set the aircraft's failsafe to <b>Return to Home</b> and a safe RTH altitude in the DJI app.",
       "Connect the phone to the controller, open GrayGuse Lite and allow the USB accessory. Lite › UAV shows the aircraft model (the first connection needs internet for DJI registration).",
       "To fly from the terminal: Lite › UAV › LINK TO TERMINAL and scan the code from UAV Cockpit › CONNECT UAV (7.1).")}
<h3>Installing GrayGuse Terminal Lite</h3>
{steps("Copy GrayGuse-Terminal-Lite-26.1.1.apk to the phone (USB cable or download). Uninstall FT1515 if the phone has it.", "Allow installing apps from that source when Android asks.", "Open the app; allow location (maps), camera (QR codes) and, for Lite, the USB accessory.", "Optional: Settings › ALLOW SCREEN LOCK so ZEROISE can also lock the phone.")}
<h3>Administrator items</h3>
{ul("Map packs and NSW imagery (Maps › Map packs), AI USB stick, SDR decoders, Signal (signal-cli) and new GrayGuse versions <b>(administrator)</b>.",
    "Requests for another time zone for your user <b>(administrator)</b>.")}
""")

# ---------------------------------------------------------------- 10 Files
M.sec(10, "Your files and data", f"""
<h3>GRAYGUSE PC folder</h3>
{table(["Folder", "Contents"], [
 ["downloads", "Browser downloads"], ["use grayguse", "Guides for using the terminal"], ["RATEL, procedures, survival", "Reference material for Lookup"],
 ["NAV › maps / elevation / routes", "Map packs, terrain, saved routes, POIs, weather cache"],
 ["medical › logs / exports / Med Info", "Encrypted logs, PDF exports, reference PDFs"],
 ["photos (› edited), videos", "Imported and edited media, annotations (.ggann.json)"],
 ["office (› notes)", "Notes, calculations, timers, calendar, encrypted contacts"],
 ["articles", "Saved articles (PDF)"], ["tools", "Optional tools installed by the administrator"]])}
<h3>How your data is protected</h3>
{ul("The whole disk is encrypted; nothing can be read without the Disk Passphrase.",
    "Passwords are stored only as salted scrypt hashes.",
    "Each user has a random data key, locked with that user's encryption key. Medical logs use AES-256-GCM with this key.",
    "Shared contacts use a random shared key with one key slot per user.",
    "Nobody can connect to the terminal from the network except the GrayGuse links you pair (UAV bridge, companion phones, phone link).",
    "Zeroise destroys the disk-encryption keys, which makes every file unreadable at once.")}
""")

# ---------------------------------------------------------------- 11 Troubleshooting
tr = [
 ["Terminal asks for the Disk Passphrase again", "Passphrase typed wrongly (Caps Lock?).", "Type it again carefully. After several failures switch off and on."],
 ["Black screen after the Disk Passphrase", "GrayGuse is starting.", "Wait 30 s. If nothing appears, hold the power key 10 s and start again; then call your administrator."],
 ["GrayGuse closed after sign-in attempts", "Three incorrect attempts.", "GrayGuse restarts by itself – the counter is reset. Check spelling and Caps Lock."],
 ["Top-row keys change volume or brightness", "Key mapping not active.", "Restart the terminal; if it persists, report it – F-keys still work inside GrayGuse."],
 ["UAV: phone cannot link to the terminal", "Different networks, or an old code.", "Same router/WLAN or the phone's hotspot; press NEW CODE and scan again."],
 ["UAV: keys do nothing", "Keyboard control off, another app on screen, or a text field has focus.", "Right panel › KEYBOARD CONTROL: ON; stay in UAV Cockpit; tap the video area."],
 ["UAV: Lite says DJI REGISTRATION FAILED", "No internet on first start.", "Connect the phone to the internet once."],
 ["UAV: no video on the terminal", "Bridge not on.", "Check Lite › UAV shows the aircraft; re-link the terminal. Video is reduced to save bandwidth."],
 ["Radio: PTT N/A", "AIOC control port not found.", "Unplug and replug the AIOC; CONNECT again."],
 ["Radio: radio does not transmit on PTT", "Wrong PTT setting.", "Radio interface › PTT: AIOC cable (DTR)."],
 ["Radio: nothing received", "Squelch too high, wrong audio input, radio volume low.", "Lower the squelch; choose the AIOC under Radio audio IN; raise the radio volume."],
 ["GPS: NO USB GPS RECEIVER FOUND", "Receiver not plugged in or not powered.", "Plug it into the hub; wait 5 s."],
 ["GPS: NO FIX YET", "No view of the sky.", "Put the receiver outside the case with open sky; wait up to 5 min for the first fix."],
 ["SatSystem: NO GNSS RECEIVER", "GPS receiver not plugged in.", "Plug it into the hub; wait 5 s."],
 ["SatSystem: satellites in view but NO FIX", "Weak signals (red bars) or few satellites used.", "Move to open sky; keep the receiver on top of the case; wait a few minutes."],
 ["SatSystem: OPTIONAL RTL-SDR NOT CONNECTED", "No SDR plugged in (it is optional).", "Plug in the RTL-SDR; GNSS works without it."],
 ["SatSystem: DECODER NOT INSTALLED", "The program for that tab is missing.", "Ask the technician."],
 ["SatSystem: no aircraft or ships", "Antenna inside the case or wrong length; out of range.", "Antenna outside and high; see the ranges table."],
 ["SatSystem: no passes listed", "No orbit data, or no GNSS position.", "UPDATE ORBIT DATA while online; get a GNSS fix."],
 ["Maps: no street map after a download", "Maps reads drives when it opens.", "Leave Maps and open it again; check the F: MAPS drive is inserted."],
 ["USB drive does not appear", "Unsupported format or damaged drive.", "Use FAT32, exFAT or NTFS; try another port on the hub."],
 ["EJECT says BUSY", "A file on the drive is still open.", "Close the file, leave Image Analyse or Lookup › LLM (STOP RUNTIME), try again."],
 ["Companion phone does not connect", "Code expired or used, different network.", "PAIR A PHONE for a new code (valid 10 min, one use); same network."],
 ["Lite: USER NOT FOUND ON THIS PHONE", "First sign-in on a phone needs the terminal.", "Connect to the terminal and sign in once; afterwards offline sign-in works."],
 ["Terminal went to sleep at 5 %", "Battery critical.", "Connect power and open the lid or press a key; unsaved changes may be lost."],
 ["No sound from speakers", "Volume or mute, Night/Quiet active, headset plugged in.", "Check F1/F2 state and SysFunc › System volume; unplug the headset."],
 ["Forgotten password or encryption key", "Neither can be recovered.", "The administrator can create a new user. Data encrypted only for the lost key is unrecoverable."],
 ["Forgotten Disk Passphrase", "Cannot be recovered.", "Contact your administrator – a technician may hold a second passphrase; otherwise the terminal must be reinstalled."],
 ["Map area is blank", "Map pack missing or display problem.", "Try the base map; RESTART GRAYGUSE; report to the administrator."],
 ["No satellite imagery", "F: MAPS drive not connected, or outside NSW.", "Plug in the F: MAPS SSD; ask the administrator to install imagery (Maps › Map packs)."],
 ["Weather shows CACHED", "No internet or F3 engaged.", "Reconnect, release F3, press refresh."],
 ["WLAN list empty", "WLAN radio off or F3 engaged.", "SysFunc › System › WLAN radio ON; release F3."],
 ["Bluetooth device will not pair", "Device needs a PIN.", "Ask the administrator."],
 ["SMS list empty", "KDE Connect lacks SMS permission on the phone.", "Grant SMS permission to KDE Connect in Android settings."],
 ["SIGNAL-CLI NOT INSTALLED", "Signal is not set up on this terminal.", "Ask the administrator."],
 ["LLM: no USB detected", "Stick not inserted or wrong layout.", "Insert the AI stick; wait 5 s; ask the administrator to check it."],
 ["LLM: RUNTIME STOPPED", "Stick removed or model too large for memory.", "Reinsert; use the small model supplied by the administrator."],
 ["Video will not play", "Unsupported codec (HEVC/H.265, many MOV).", "Convert to MP4 (H.264) or WebM."],
 ["Browser page will not load", "F3 engaged, no internet, or not an http/https address.", "Release F3; check the connection."],
 ["Contacts ask for setup again", "Shared contacts were not set up.", "Administrator: SET UP SHARED CONTACTS with the administrator key."],
]
M.sec(11, "Troubleshooting", f"""
{table(["Symptom", "Likely cause", "Remedy"], tr, "trouble")}
<h3>Contacting your administrator or support</h3>
<p>Note the S/N, the software version (SysFunc › System info), the Terminal ID if you can see it, and what you did. Logs are kept on the terminal for the technician; they contain no passwords or keys.</p>
<p>Web: <b>{WEB}</b> · Email: <b>{SUPPORT}</b></p>
""")

# ---------------------------------------------------------------- 12 Care
M.sec(12, "Care and updates", f"""
{ul("<b>Updates:</b> new GrayGuse versions and settings changes are installed by your administrator from a signed USB drive. Your users and files are kept.",
    "<b>Backups:</b> your administrator backs up the terminal regularly. Export what you need (notes, PDFs, photos) to a USB drive in good time.",
    "<b>Housekeeping:</b> delete medical PDF exports and downloads you no longer need; empty the photos › edited folder after transfer.",
    "<b>Power:</b> use SysFunc › SHUT DOWN PC; GrayGuse closes its files cleanly first. Charge the terminal and the power bank after each task.",
    "<b>Case:</b> keep the terminal in its case with the lid closed when moving. Wipe the screen with a dry microfibre cloth. Keep ports dry; let a wet terminal dry before charging.",
    "<b>Battery:</b> for storage over a month, leave it at about 50 % and switched off.")}
<h3>Before deployment checklist</h3>
{table(["✓", "Check"], [["☐", "Disk Passphrase known to the authorised holders."], ["☐", "Signed in as each user; encryption keys verified (open Medical Logs)."], ["☐", "Shared contacts set up; phones paired."], ["☐", "F1–F10 tested; F3 tested off and on."], ["☐", "Radio check through the AIOC; GPS fix."], ["☐", "Map pack and imagery drive present; Maps shows imagery."], ["☐", "AI stick tested (if used)."], ["☐", "Terminal and power bank charged."]], "narrow")}
""")

# ---------------------------------------------------------------- 13 Specs
M.sec(13, "Specifications", table(["Item", "Specification"], [
 ["Model", "GrayGuse F-TERMINAL 1515"], ["Software version", f"GrayGuse {VER} – {MILESTONE}"], ["S/N · ARN · NSN", f"{SN} · {ARN} · {NSN}"],
 ["Hardware", "Dell Chromebook 3110 2-in-1 (Intel Celeron, Jasper Lake), 11.6\" touchscreen, used in laptop position"],
 ["System", "Debian 13 Linux, full-disk encryption (LUKS), starts directly into GrayGuse"],
 ["Application runtime", "Electron 44 (Chromium), React 19"],
 ["Interface font", "Natural Mono (slashed zero)"], ["Display modes", "Normal, Night (red monochrome), Quiet (blank), user colour schemes ≥ 7:1 contrast"],
 ["Function keys", "Top row = F1–F10; F9 user key; F10 sign out / hold 3 s zeroise"],
 ["Users", "Up to 5 including the administrator"], ["Encryption", "Disk: LUKS2 (AES-XTS); data: scrypt password hashing, AES-256-GCM, per-user key slots"],
 ["Zeroise", "Destroys the disk-encryption keys and powers off; Disk Passphrase required from the sign-in screen"],
 ["Maps", "MapLibre GL, PMTiles; MGRS/UTM grid; WMM magnetic declination"], ["Imagery", "NSW Spatial Services: 4 m (z0–15), 0.25 m (z16–19) region"],
 ["GPS / SatSystem", "USB NMEA receiver (u-blox): GPS, GLONASS, Galileo, BeiDou, QZSS, SBAS; sky plot, C/N0, DOP"],
 ["SDR (optional)", "RTL-SDR: ADS-B 1090 MHz, AIS 162 MHz, Meteor-M LRPT 137.9 MHz with SGP4 pass prediction"],
 ["Drives", "G: AI MODEL · D: IMAGE ANALYSE · F: MAPS (assigned once after installation)"],
 ["Map installer", "Built in (administrator): Protomaps street map + Terrarium terrain per area; NSW imagery"],
 ["Radio", "UHF CH1–80, VHF, HF; AIOC USB audio with DTR PTT (RTS for Digirig-type); PTT WAIT 0.5 s, tail 0.3 s; Morse 700 Hz sidetone"],
 ["Transcription", "whisper.cpp, English, on the terminal"],
 ["Phone link", "KDE Connect protocol v7, UDP 1716, TCP 1716–1764, mutual TLS"],
 ["UAV link", "TLS WebSocket, ports 18450–18460, certificate pinned via QR; stick stream 10 Hz; hover after 0.5 s silence"],
 ["Companion link", "TLS WebSocket, ports 18470–18480, one-time pairing code, per-device token"],
 ["Battery guard", "Warnings 25/15/10 %, sleep countdown 15 s at 5 %"], ["Messaging", "Signal via signal-cli (≤ 5 chats)"],
 ["Browser", "≤ 10 tabs, in-memory session, DuckDuckGo Lite search"], ["Local AI", "llama.cpp from the G: AI USB only, 127.0.0.1"],
 ["Region", "Australia/Sydney time zone, English (Australian)"],
 ["Tones", "Input, alert, error, message"]]))

# ---------------------------------------------------------------- 14 Legal
M.sec(14, "Legal information", f"""
<h3>Copyright</h3>
<p>© 2026 GrayGuse F-Devices. All rights reserved. GrayGuse F-TERMINAL 1515 software, interface design, artwork and this handbook are protected by copyright. No part may be reproduced or distributed without written permission, except as permitted by law.</p>
<h3>Trade marks, logos and attributions</h3>
<p>GrayGuse, F-TERMINAL and the GrayGuse chevron logo are trade marks of GrayGuse F-Devices.</p>
{logos_html("Also: Chromebook (Google LLC), u-blox (u-blox AG), GL.iNet (GL Technologies), Anker (Anker Innovations), Samsung, SanDisk (Western Digital), Pelican (Pelican Products), Baofeng, RTL-SDR Blog, Protomaps, MapLibre, NSW Spatial Services, Open-Meteo.")}
<h3>Warranty</h3>
<p>GrayGuse is a non-commercial concept and is not for sale. GrayGuse F-Devices is not liable for loss of data, loss of profit or consequential loss arising from use of the terminal, to the extent permitted by law. Nothing in this notice excludes rights you may have under the Australian Consumer Law. Replacing the terminal's firmware and operating system for GrayGuse means the computer maker's own software support no longer applies.</p>
<h3>Not certified for navigational, aviation or medical use</h3>
<p>Maps, routes, headings, weather, UAV displays, radio functions, medical forms and AI answers are aids only and may be incomplete, out of date or wrong. Always use approved primary systems and procedures.</p>
<h3>Privacy</h3>
<p>GrayGuse stores data only on the terminal. It sends map positions to Open-Meteo when you request weather online, and exchanges data with services you connect (phone, Signal, web sites). It does not send usage data to GrayGuse F-Devices.</p>
<h3>Map and data attributions</h3>
{ul("Satellite imagery © State of New South Wales (Spatial Services, a business unit of the Department of Customer Service NSW), licensed under CC BY 4.0.",
    "Street map data © OpenStreetMap contributors (ODbL), map tiles via Protomaps.",
    "Base map: Natural Earth (public domain). Terrain: AWS/Mapzen terrain tiles (various open licences).",
    "Weather and elevation: Open-Meteo.com (CC BY 4.0). Magnetic model: NOAA World Magnetic Model. Places: GeoNames (CC BY 4.0).")}
<h3>Open-source software</h3>
<p>GrayGuse includes open-source components used under their licences: Electron (MIT), React (MIT), Zustand (MIT), MapLibre GL JS (BSD-3-Clause), PMTiles (BSD-3-Clause), pdf.js (Apache-2.0), proj4js (MIT), mgrs (MIT), geomagnetism (Apache-2.0), node-qrcode (MIT), ws (MIT), scrypt-js (MIT), all-the-cities (MIT), whisper.cpp and the Whisper tiny.en model (MIT), satellite.js (MIT), go-pmtiles (BSD-3-Clause), Capacitor (MIT), OkHttp (Apache-2.0), Inter (SIL OFL 1.1), Natural Mono © 2024 Vasily Draigo, derived from Noto Sans Mono (SIL OFL 1.1). The terminal's system is Debian GNU/Linux with cage, keyd, NetworkManager, BlueZ, PipeWire and other free software under their own licences (GPL, LGPL, MIT and others); the source is available from Debian. Separately installed programs keep their licences: llama.cpp (MIT), signal-cli (GPL-3.0), KDE Connect (GPL), dump1090 / readsb (GPL), AIS-catcher (GPL-3.0), SatDump (GPL-3.0), rtl-sdr (GPL-2.0). The DJI Mobile SDK is used under DJI's developer terms.</p>
<h3>Drones and radio</h3>
<p>Operate aircraft under CASA rules (registration, operator accreditation, standard operating conditions such as 120 m height, visual line of sight, away from people and controlled airspace unless authorised). Some government and defence organisations restrict DJI equipment – check your organisation's policy. Radio transmission requires the appropriate ACMA licence for the band; equipment must be approved for the service you use.</p>
<h3>Identifiers and addresses</h3>
<p class="small">The serial number, ARN, NSN, web address and support e-mail shown in this handbook are illustrative placeholders. They are not registered with any national codification bureau or government register and may not be active.</p>
""")

# ---------------------------------------------------------------- 15 Contributors
M.sec(15, "Contributors", f"""
<div class="contrib">
<div><b>Max Raguse</b><span>Founder, product owner and concept and interface designer. Defined the GrayGuse field-terminal concept, application suite, function-key scheme, visual identity and operational requirements; tested every version on real hardware.</span></div>
<div><b>Claude</b> (AI model by Anthropic)<span>Software engineering: architecture, application code, Linux terminal system, encryption, phone-link and messaging integration, maps and imagery tooling, Android apps, automated tests, technical documentation and this handbook – working to the founder's specification and decisions.</span></div>
</div>
<h3>Acknowledgements</h3>
<p>NSW Spatial Services for open imagery; the OpenStreetMap, Protomaps, MapLibre, Electron, Debian, llama.cpp, whisper.cpp, KDE Connect and signal-cli communities; the AIOC and MrChromebox projects; Vasily Draigo for Natural Mono.</p>
<h3>Document information</h3>
{table(["", ""], [["Title", "GrayGuse F-TERMINAL 1515 Owner's Handbook"], ["Applies to", f"GrayGuse {VER} – {MILESTONE}"], ["Issue", ISSUE], ["Language", "English (Australian)"]], "narrow")}
""")

# ---------------------------------------------------------------- 16 Service record
M.sec(16, "Service record and notes", table(["Date", "Version installed / service performed", "By", "Initials"], [["", "", "", ""]] * 12, "record") + "<h3>Notes</h3>" + "<div class='lines'></div>")


if __name__ == "__main__":
    M.build()
