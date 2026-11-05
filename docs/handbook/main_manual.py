#!/usr/bin/env python3
"""GrayGuse F-TERMINAL 1515 Owner's Handbook (Beta 4)."""
from hb_common import *

VER = "0.4.0-beta.4"
ISSUE = "Issue 2 · 05 NOV 2026"
M = Manual(
    name="main", cover_title="OWNER'S HANDBOOK", cover_sub="Operation · Troubleshooting · General instructions",
    header_title="F-TERMINAL 1515 · OWNER'S HANDBOOK", version=VER, issue=ISSUE,
    plate=[("MODEL", "F-TERMINAL 1515"), ("SOFTWARE", VER), ("S/N", SN), ("ARN", ARN), ("NSN", NSN), ("WEB", WEB)],
    cover_ids=[("S/N", SN), ("ARN", ARN), ("NSN", NSN), ("VERSION", f"{VER} · Windows Beta 4")],
    back_line=f"Model F-TERMINAL 1515 · S/N {SN} · {ARN} · NSN {NSN}",
    filename="GrayGuse-F-TERMINAL-1515-Owners-Handbook.pdf",
)

# ---------------------------------------------------------------- 1 Safety
M.sec(1, "Important safety and security notices", f"""
<p>Read this handbook before you use your GrayGuse F-TERMINAL 1515. Keep it with the terminal. Notices in this handbook use the following signal words:</p>
{table(["Signal word", "Meaning"], [
 ['<span class="sig warn">WARNING</span>', "A situation that could lead to loss of data, compromise of information or unsafe decisions if it is ignored."],
 ['<span class="sig caution">CAUTION</span>', "A situation that could cause the terminal or a function to behave unexpectedly."],
 ['<span class="sig info">NOTE</span>', "Helpful information or a beta limitation."]])}
{note("warn", "WARNING – BETA SOFTWARE.", "This is Beta 4 of a prototype. It is not certified for operational, navigational, aviation or medical use. Always carry and use approved primary equipment and procedures.")}
{note("warn", "WARNING – THREE INCORRECT SIGN-IN ATTEMPTS.", "Three failed sign-ins end GrayGuse. In the field version this triggers zeroisation. In this beta the program closes and the counter resets when it is restarted – no data is deleted.")}
{note("warn", "WARNING – ENCRYPTION KEYS CANNOT BE RECOVERED.", "Medical logs and shared contacts are encrypted with your encryption key. If every key holder forgets their key, the data is permanently unreadable. GrayGuse never stores or displays keys or passwords.")}
{note("warn", "WARNING – INTERNET BROWSER IS INSECURE DURING OPERATIONS.", "Use it only when the tactical situation permits. Press F3 at any time to isolate the terminal.")}
{note("caution", "CAUTION – REAL AND SIMULATED HARDWARE.", "From Beta 4 GrayGuse can fly real DJI aircraft (through GrayGuse Terminal Lite) and key a real radio (through a USB interface). Without them, radio and UAV are simulated, and satellite reception is not connected. Simulated functions are always labelled SIMULATED, PLACEHOLDER or NOT CONNECTED; GrayGuse never reports a simulated link as real.")}
{note("warn", "WARNING – FLYING AND TRANSMITTING.", "Flight control and radio transmission in this beta have been tested with simulators only. Test with real equipment in safe conditions first, keep the DJI controller in hand, and transmit only with the right licence.")}
{note("caution", "CAUTION – ZEROISE IS NOT ACTIVE IN THIS BETA.", "The F12 zeroise workflow signs you out only. It does not wipe the computer.")}
{note("info", "NOTE – LOCAL AI.", "Answers from the optional local language model (Lookup › LLM) can be wrong. Use them for reference only, never as the sole basis for a decision.")}
<h3>Security markings</h3>
<p>Notes, logs and routes created by GrayGuse carry the marking <b>[SEC=OFFICIAL]</b>. Medical items carry <b>[SEC=OFFICIAL - SENSITIVE MEDICAL DATA]</b>. Handle printed or exported material according to your organisation's rules.</p>
""")

# ---------------------------------------------------------------- 2 About
M.sec(2, "About your terminal", f"""
<p>GrayGuse F-TERMINAL 1515 is a tactical suite of field applications under one program. The Windows 10/11 beta establishes the interface, applications, data formats and hardware interfaces. The final product runs as the primary application of a dedicated Linux field laptop and starts automatically when the laptop boots.</p>
<h3>Application suite</h3>
{table(["Application", "Purpose", "Beta 4 status"], [
 ["Landing page", "Launcher, status, sign-in information", "Complete"],
 ["UAV Cockpit", "Live video, telemetry and keyboard flight control of DJI aircraft", "Flies DJI aircraft through the GrayGuse Terminal Lite bridge (see 7.1)"],
 ["Maps Offline + Weather", "Offline maps, NSW satellite imagery, search, POIs, routes, weather", "Complete; GPS and weather-sensor connection points ready"],
 ["SatSystem", "Satellite systems viewer", "Placeholder"],
 ["Coms", "Radio UHF/VHF/HF, WLAN, Ethernet, Bluetooth, Cellular (phone link), Signal", "USB radio interface with built-in transcription; networks, phone link and Signal live"],
 ["Image Analyse", "Import, view, annotate, edit and export photos (incl. RAW) and video", "Complete"],
 ["Lookup", "Local procedures, saved articles, local AI (LLM) from USB", "Complete"],
 ["Internet Browser", "Basic private browser, max. 10 tabs, no history", "Complete – <i>insecure during operations</i>"],
 ["Office", "Notes, scientific calculator, stopwatch/countdowns, calendar", "Complete"],
 ["SysFunc Admin", "Settings, users, colour schemes, keys, isolation, power", "Complete (Linux-only items marked *)"],
 ["Medical Logs", "Encrypted CASEVAC (9-line + MIST-AT) and minor logs, PDF export", "Complete – syncs with GrayGuse Terminal Lite; not a certified medical record"],
 ["Companion apps (Android)", "GrayGuse Terminal Lite and FT1515", "New in Beta 4 – see section 8"]])}
<h3>What you receive</h3>
{ul("<b>GrayGuse-F-TERMINAL-" + VER + "-Setup-x64.exe</b> – assisted installer (recommended).",
    "<b>GrayGuse-F-TERMINAL-" + VER + "-portable-x64.exe</b> – runs without installing (slower to start: it unpacks itself each time).",
    "<b>GrayGuse Imagery Downloader</b> – separate program that downloads and updates the NSW satellite imagery pack. From Beta 4 it runs at the same time as GrayGuse.",
    "<b>GrayGuse Terminal Lite</b> and <b>FT1515</b> – Android apps for your phone (see section 8 and the separate Lite user guide).",
    "This handbook, plus the logo and icon artwork.")}
<h3>Terminal identification</h3>
<p>Your terminal's model, software version, serial number (S/N), asset reference (ARN) and NATO Stock Number (NSN) are on the identification plate opposite the contents. Quote them when you contact support.</p>
""")

# ---------------------------------------------------------------- 3 Install
M.sec(3, "Installation and first start", f"""
<h3>System requirements</h3>
{table(["", "Minimum", "Recommended"], [
 ["Operating system", "Windows 10 64-bit", "Windows 11 64-bit (Linux in the field version)"],
 ["Processor", "4-core Intel or AMD", "6-core Intel"],
 ["Memory", "8 GB", "16 GB (needed for the local AI)"],
 ["Storage", "2 GB + map packs", "500 GB SSD (imagery pack 55–110 GB)"],
 ["Display", "1024 × 640", "1600 × 1000 or larger"],
 ["Graphics", "WebGL-capable (or Safe graphics mode)", "Integrated Intel graphics or better"]])}
<h3>Installing</h3>
{steps("Close any running copy of GrayGuse (Task Manager › end all <b>GrayGuse</b> tasks).",
       "Double-click <b>GrayGuse-F-TERMINAL-…-Setup-x64.exe</b>. If Windows SmartScreen appears, choose <b>More info › Run anyway</b> (the beta is not code-signed).",
       "Follow the installer. It needs no administrator rights and creates <b>C:\\GRAYGUSE PC</b> for your files.",
       "Start GrayGuse from the desktop or Start menu. Start-menu shortcuts: <b>GrayGuse</b> (full screen kiosk), <b>GrayGuse (windowed)</b> and <b>GrayGuse (safe graphics)</b>.")}
{note("info", "NOTE.", "Uninstalling GrayGuse keeps C:\\GRAYGUSE PC and your user data, so a reinstall picks up where you left off.")}
<h3>First start – creating User 1 (admin)</h3>
<p>On the very first start GrayGuse asks you to create User 1, who holds all rights (admin). Choose a username (min. 3 characters), a password (min. 6) and a separate <b>encryption key</b> (min. 10, different from the password). Enter each twice.</p>
{img("m-provision", "Initial provisioning – User 1 (all rights)")}
<h3>First sign-in as admin – shared contacts</h3>
<p>After the admin's first sign-in GrayGuse asks to <b>set up shared contacts</b>. This creates the encrypted contacts document used by Coms › Cellular. Enter the admin encryption key and confirm. Every user later created by the admin gets their own key slot, so each user opens the contacts with <i>their own</i> encryption key. You can postpone this; it is offered again at the next sign-in.</p>
<h3>One-time network-isolation setup (for full F3)</h3>
<p>For F3 to switch off <i>every</i> network adapter, including Ethernet, run the one-time setup: <b>SysFunc Admin › System › Network isolation (F3) › SET UP</b> and accept the Windows administrator prompt. Two protected tasks are installed (\\GrayGuse\\Isolate and \\GrayGuse\\Restore). Without them F3 still switches WLAN and Bluetooth off and cuts all GrayGuse links.</p>
""")

# ---------------------------------------------------------------- 4 Sign in
M.sec(4, "Signing in and out", f"""
{img("m-signin", "Sign-in screen", "80%")}
<p>Type your username and password and press <b>Enter</b>. Your username is visible while you type; the password never is. After sign-in GrayGuse never shows your username or password again – the status bar shows only <b>Signed in: User n</b>.</p>
{table(["Message", "Meaning", "Action"], [
 ["USER NOT FOUND", "No user with that name exists.", "Check the spelling. Usernames are not case-sensitive."],
 ["INCORRECT PASSWORD", "The user exists but the password is wrong.", "Re-enter carefully. Watch the attempts remaining."],
 ["n ATTEMPTS REMAINING", "Failed attempts are counted.", "After the third failure GrayGuse closes (beta)."]])}
{img("m-signin-error", "A failed attempt with the attempts counter", "80%")}
<h3>Night mode at start</h3>
<p>GrayGuse always starts in <b>Night</b> mode (red monochrome, dimmed, quiet). Press {kbd("F2")} to switch to normal colours.</p>
<h3>Signing out</h3>
<p>Press {kbd("F12")} once. A confirmation appears: press {kbd("F12")} again to sign out, or <b>ESC</b> to cancel. Signing out closes every application, locks Medical Logs and contacts, clears the browser and restores the default colour scheme.</p>
{img("m-f12-signout", "F12 – sign-out confirmation", "80%")}
""")

# ---------------------------------------------------------------- 5 Interface
M.sec(5, "The GrayGuse interface", f"""
{img("m-landing", "Landing page after sign-in (normal colours)")}
<h3>Layout</h3>
{table(["Area", "Description"], [
 ["Status bar (top)", "Local time (e.g. <b>2105 hrs (+11 UTC)</b>) above ZULU time, date, the pinned Office timer, sign-in state (pulses gently), and indicators for volume, WLAN, Bluetooth, battery % and runtime. Level icons show 1–3 bars (≤33 / ≤66 / >66 %)."],
 ["Primary task display (centre)", "The working area of the current application. After BACK the last application stays here until you launch another one."],
 ["Right panel", "On the landing page: the application launcher. In an application: BACK, context controls and lists."],
 ["Bottom panel", "Short instructions for the current screen."]])}
<h3>Launcher</h3>
<p>Click an application name in the right panel or use its function key. Medical Logs is shown in red. The applications keep their state while you switch: text you typed, selections, map position, timers and the selected radio channel are all still there when you come back.</p>
<h3>Messages</h3>
{table(["Appearance", "Type"], [
 ["Black box, green outline and label, magenta text", "Information (e.g. EXPORTED, IMPORTED)"],
 ["Same, starting <b>MSG -</b>", "Incoming message or call: <b>MSG - CELLULAR MSG: (sender)</b>, <b>MSG - INCOMING CALL CELL: (sender)</b>, <b>MSG - SIGNAL APP MSG: (sender)</b>, <b>MSG - SIGNAL APP CALL: (sender)</b>"],
 ["Red", "Warning or error (e.g. COMS KILLED, IMPORT FAILED)"]])}
{img("b4-messages", "Incoming messages and calls, shown wherever you are in GrayGuse", "85%")}
<h3>Tones</h3>
<p>The built-in speaker uses four tones: <b>input</b> (key/confirm), <b>alert</b> (attention, also every warning message), <b>error</b>, and – new in Beta 4 – the <b>message</b> tone, a short rising two-note chirp played with every information message and every incoming MSG, so it is never confused with a warning. If an error happens while you hold a key – for example holding F4 with no channel selected – the error tone sounds for as long as you hold the key. Coms, the browser and video playback use normal audio.</p>
<h3>Countdown alerts</h3>
<p>When an Office countdown ends, a message with an <b>ACK</b> button appears and the alert tone repeats every 2 seconds until you press ACK (silent in Night and Quiet). A countdown pinned to the banner flashes red/black; other countdowns alert in the bottom-right corner.</p>
{img("b3-countdown-alert", "Office timer pinned to the banner", "85%")}
<h3>Terminal battery</h3>
{table(["Battery", "What happens"], [
 ["25 %, 15 %, 10 %", "Warning: TERMINAL BATTERY LOW – connect AC power."],
 ["5 %", "<b>TERMINAL BATTERY CRITICAL - SLEEPING</b> with a 15-second countdown, then the terminal sleeps. <b>SLEEP NOW</b> sleeps at once; <b>CANCEL</b> keeps the terminal awake (asked again every 5 minutes on battery)."],
 ["5 % while flying or in Medical Logs", "No sleep – a red message asks you to connect AC power now."]])}
{note("caution", "CAUTION.", "The 5 % warning is your cue to plug the terminal in and carry on working on AC power. If you keep working on battery, work may not be saved.")}
{img("b4-battery-critical", "Battery critical – sleep countdown", "80%")}
""")

# ---------------------------------------------------------------- 6 F keys
fk = [
 ["Quiet", "F1", "Speaker and screen ‘X’", "Toggles screen and speakers off and on. The screen goes black and GrayGuse mutes. While Quiet is on only F1, F3 and F12 act. Pauses supported actions; a connected UAV is told to HOLD position.", "The backlight is not switched off (Windows wakes the screen on input)."],
 ["Night", "F2", "Crescent moon", "Red monochrome filter; brightness to 50 % and volume to 20 % unless already lower; ‘HEADPHONES RECOMMENDED’ for 2 s. GrayGuse starts in Night mode.", "Brightness only on displays that support it. Levels are not raised again when Night is turned off."],
 ["Coms disconnect", "F3", "Globe with ‘X’", "Isolates the terminal: all network adapters off (after the one-time setup), Bluetooth off, phone link, Signal, browser and all GrayGuse links stopped. Press again to restore exactly the previous state.", "Also cuts the UAV link, the USB radio and companion phones. Also available as SysFunc › ISOLATE PC and Browser › KILL ALL CONNECTIONS. A UAV follows its own link-loss setting (normally hover, then return home)."],
 ["PTT", "F4", "‘PTT’", "Hold to talk on the selected channel. ‘PTT WAIT’ for 0.5 s, then transmit; 0.3 s tail after release.", "Coms must have a channel selected; otherwise the error tone holds. Keys the radio when a USB radio interface is connected; otherwise simulated."],
 ["UAV Cockpit", "F5", "Drone", "Jumps to UAV Cockpit; continues from its previous state.", "Flight keys (W A S D …) are listed in 7.1."],
 ["Maps Offline", "F6", "N-E-S-W diamond", "Jumps to Maps; continues from its previous state.", ""],
 ["Lookup", "F7", "Question mark", "Jumps to Lookup; continues from its previous state.", ""],
 ["Office", "F8", "‘Aa’", "Jumps to Office; continues from its previous state.", ""],
 ["User key 1", "F9", "‘KEY1’", "User-defined action.", "Assign in SysFunc › F9–F11 keys."],
 ["User key 2", "F10", "‘KEY2’", "User-defined action.", "As above."],
 ["User key 3", "F11", "‘KEY3’", "User-defined action.", "As above."],
 ["Zeroise / sign out", "F12", "Red key", "Press: sign out (press again to confirm). Hold 3 s: zeroise screen with a fast siren and flashing red label; press F12 once to confirm, ESC to cancel.", "Beta: zeroise signs out only – nothing is deleted. Siren silent in Night, Quiet or when muted."],
]
M.sec(6, "Function keys", f"""
<p>The function keys work everywhere in GrayGuse while it has focus, including inside text fields and browser tabs. No other actions may be assigned to them, except F9–F11.</p>
{table(["Function", "Key", "Symbol", "What it does", "Notes (Beta 4)"], [[a, kbd(k), s, d, n] for a, k, s, d, n in fk], "fkeys")}
<p class="small">Jumping between applications pauses the one you leave and holds its state in memory; jumping back continues it. Connections are held but not altered. Zeroising cannot be undone – in the field version, return the terminal to GrayGuse via OPSEC systems.</p>
{note("caution", "CAUTION – Fn KEY.", "Many laptops send media functions (volume, brightness) from the F-keys unless Fn or Fn-Lock is engaged. Set Fn-Lock (keyboard or BIOS) for field use.")}
<div class="two">{img("m-quiet", "F1 Quiet – screen black")}{img("m-f12-zeroise", "F12 held 3 s – zeroise confirmation")}</div>
""")

# ---------------------------------------------------------------- 7 Apps
M.sec(7, "Using the applications", "")

M.sub("s7-1", "7.1 UAV Cockpit", f"""
{img("b4-uav-flying", "Flying from the terminal: live video and display, the key legend at the bottom (pressed keys light up)")}
<p>The terminal flies DJI aircraft through <b>GrayGuse Terminal Lite</b> on the phone or DJI controller connected to the aircraft (the "bridge"). DJI only allows its own Mobile SDK on Android to control its aircraft, so the phone always sits between the terminal and the drone: the terminal turns your keys into readable commands (for example "FWD + RIGHT · ALT UP · 40 %"), the bridge turns them into DJI stick commands and sends video and telemetry back.</p>
<h3>Connecting</h3>
{steps("Set up the aircraft, DJI controller and GrayGuse Terminal Lite (section 9, <i>DJI aircraft</i>). Phone and terminal must be on the same network – WLAN or the phone's hotspot.",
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
<h3>Buttons</h3>
<p><b>TAKE OFF</b> (asks for confirmation), <b>HOLD</b>, <b>RTH</b> (return to home), <b>LAND</b> (asks for confirmation), <b>PHOTO</b>, and <b>DISCONNECT</b>.</p>
<h3>Units</h3>
<p>Right panel › Units: <b>AVIATION</b> (kt, ft, ft/min, hPa) or <b>METRIC</b> (km/h, m, m/s, hPa).</p>
{img("b4-uav-metric-ir", "Metric units, IR camera selected", "80%")}
<h3>Safety</h3>
{ul("The DJI controller always has priority: moving its sticks or pressing its pause/RTH button overrides the terminal.",
    "If the terminal stops sending (link lost, F3, GrayGuse closed), the bridge makes the aircraft hover within 0.5 s; if the link to the controller is lost, the aircraft does what its DJI failsafe setting says (normally return home).",
    "<b>F1 Quiet</b> sends HOLD. <b>F3</b> cuts the link.",
    "A simulated bridge (for practice, see section 9) is always labelled <b>SIMULATED BRIDGE – NOT A REAL AIRCRAFT</b>.",
    "Fly within CASA rules (see section 14). Check DJI's no-fly zones before flight.")}
{note("warn", "WARNING – BETA.", "Flight control through the bridge has been tested with a simulated aircraft only. Test it with a real aircraft in an open area, at low height, with the DJI controller in your hands, before relying on it.")}
""")

M.sub("s7-2", "7.2 Maps Offline + Weather", f"""
{img("m-maps-home", "Maps home")}
<p>Maps works without internet. It uses the built-in base map, an optional NSW/QLD street map pack, terrain and the NSW satellite imagery pack.</p>
<h3>Explore and POIs</h3>
{ul("Drag to pan, scroll to zoom. The readout shows the grid reference (MGRS) and latitude/longitude under the map centre.",
    "<b>Click the map to add a point of interest (POI).</b> Name it and press SAVE. Its elevation is added from terrain data.",
    "The <b>grid</b> button cycles GR (MGRS) rulers, LAT/LONG rulers and OFF. The grid lines are grey; ruler numbers along the top are slanted so neighbouring numbers never overlap. The grid follows the UTM zone at the map centre.",
    "<b>Search</b> (box in the toolbar): type a place name (any place in Australia with about 1,000 people or more – Wollongbar is the smallest kind listed), a latitude/longitude (-28.82, 153.40 or 28°49'05\"S 153°23'49\"E) or a grid reference (full 56J NP 04739 06837, or a short 047 068 in the square shown). Press Enter: the map flies there and a red pin marks it.",
    "Click the <b>compass rose</b> (with degrees) to face north again.",
    "Base and hybrid buttons switch between satellite imagery and the street map and overlay labels (hybrid is off by default). Imagery replaces the street map in NSW; QLD shows the street map.")}
{img("b4-map-search", "Search result (Wollongbar) with the grey grid and slanted ruler numbers")}
<h3>Routes</h3>
{img("b3-maps-route", "A route with stops, leg speed, totals and the elevation profile")}
{steps("Open <b>Routes</b> and press <b>NEW ROUTE</b>.",
       "Click the map to add waypoints, then click the route-mode button again to stop adding.",
       "Choose the movement type (walk, run, camo, vehicle) – it sets the default speed.",
       "<b>Right-click a waypoint</b> to rename it or add a <b>stop</b> (minutes). <b>Right-click a leg</b> to set its speed.",
       "Read the table: distance, true and magnetic headings (and mils), ETA per leg. Totals show <b>duration</b> (including stops), <b>gain</b> and <b>descent</b>.",
       "Press <b>SAVE</b>. Routes are stored in GRAYGUSE PC › NAV › routes.")}
<h3>Weather</h3>
<p>When online, weather comes from Open-Meteo and is labelled <b>CURRENT</b>. Offline, the last result is shown labelled <b>CACHED</b> with its age. Readouts for a future GPS receiver and weather sensor appear here once connected.</p>
<h3>Units</h3>
<p>SysFunc › Units switches between metric and imperial (mi, ft, mph, °F, wind in mph). UAV Cockpit has its own unit setting (7.1).</p>
<h3>Map packs and satellite imagery</h3>
{ul("<b>Street map / terrain:</b> run <b>BUILD-MAP-PACK.cmd</b> (in the installed resources › map-pack folder). Full detail is several GB and can take hours.",
    "<b>Satellite imagery (NSW Spatial Services):</b> 4 m detail to 250 km inland plus 0.25 m detail from 15 km south of Grafton to the QLD border. Download it with the <b>GrayGuse Imagery Downloader</b> (TEST first, then FULL; resumes automatically, UPDATE refreshes changed tiles).",
    "In <b>Maps › Map packs</b> set the imagery folder (for example D:\\NSW-IMAGERY). The status line shows the tiles found.")}
""")

M.sub("s7-3", "7.3 SatSystem", """
<p>SatSystem is reserved for the satellite systems viewer. In Beta 4 it shows a placeholder. Satellite reception and tracking require the field hardware and are not part of this beta.</p>
""")

M.sub("s7-4", "7.4 Coms", f"""
<div class="two">{img("m-coms-select", "Coms – radio type")}{img("b2-coms-uhf", "UHF tuner with push to talk (Night mode)")}</div>
<p>The right panel lists the connections: <b>Radio UHF/VHF/HF, WLAN, Cellular, Ethernet, Bluetooth, Signal messaging</b>.</p>
<h3>Radio</h3>
{ul("Choose UHF (CH1–80), VHF (by MHz) or HF (free kHz and marine presets). Emergency channels are shown in red.",
    "Hold <b>PUSH TO TALK</b> or {0}. The panel shows ‘PTT WAIT’ for 0.5 s, then transmit; a 0.3 s tail follows release.".format(kbd("F4")),
    "Without a radio interface the radio is <b>SIMULATED – NO TX</b>. With a USB radio interface connected the title shows <b>USB RADIO – LIVE</b>.",
    "Morse: type text, send it (sidetone 700 Hz), and translate received Morse.",
    "EXPORT / UPDATE NOTE saves the transcript as an Office note named BAND-TOKEN-DATE-TIME-USERn.")}
<h3>USB radio interface (Baofeng and similar)</h3>
{img("b4-radio-usb", "USB radio live: the right panel holds the interface settings; each transmission is transcribed")}
<p>A handheld radio connects through a USB audio + PTT interface (for example <b>Digirig Mobile</b> with the cable for your radio). In <b>Coms › UHF/VHF/HF › right panel › Radio interface</b>:</p>
{steps("Choose <b>USB RADIO</b>.",
       "Pick the interface under <b>Radio audio IN</b> and <b>Radio audio OUT</b> (usually “USB Audio Device”).",
       "Press <b>CONNECT</b>. The status shows <b>AUDIO OK · PTT OK</b>. PTT N/A means no USB serial port was found – reconnect the interface.",
       "Set the <b>squelch</b> so the meter stays grey when nobody talks and turns green when a transmission arrives.",
       "Set the radio's channel <b>on the radio itself</b> – GrayGuse cannot change a Baofeng's channel over USB yet.")}
<p><b>Receiving:</b> when the level rises above the squelch the transmission is recorded; when it stops it is <b>transcribed on this terminal</b> and appears in green as RX with time, channel and text. <b>Play received audio</b> also plays it through the speakers.<br>
<b>Transmitting:</b> F4 / PUSH TO TALK keys the radio and sends your microphone to it; your transmission is transcribed too (red, TX).</p>
<p>Transcription runs entirely on the terminal (whisper.cpp, English). It needs the speech model once: <b>DOWNLOAD SPEECH MODEL</b> (148 MB, see section 9). Transcripts also appear in FT1515.</p>
{note("warn", "WARNING – LICENSING.", "Transmitting needs the right licence for the band. Many Baofeng handhelds are not approved for UHF CB in Australia, and the amateur bands need an amateur licence.")}
<h3>WLAN</h3>
{img("m-coms-wlan", "WLAN manager")}
<p>Scan, connect (with password), switch, disconnect, forget networks and view full details of the connected network. Passwords are stored by Windows, never by GrayGuse. If Windows blocks scanning, GrayGuse shows a location-services message – turn on <i>Settings › Privacy › Location</i>.</p>
<h3>Ethernet</h3>
<p>Shows adapter details and live upload/download speed. With no cable: <b>NO ETHERNET CONNECTION – WLAN ACTIVE</b>.</p>
<h3>Bluetooth</h3>
<p>Lists saved and nearby devices. RESCAN, PAIR and FORGET. Devices that need a PIN may still show the Windows pairing dialog.</p>
<h3>Cellular (phone link)</h3>
{img("b3-cellular", "Cellular – phone link, dialler and shared contacts")}
{steps("Install <b>KDE Connect</b> on the Android phone and connect it to the same network as the terminal.",
       "In Coms › Cellular turn <b>PHONE LINK</b> on. Allow GrayGuse on <b>Private networks</b> when Windows Firewall asks.",
       "Pair from GrayGuse and accept on the phone (or the other way round).",
       "Use the dialler: CALL hands the number to the phone, which places the call. SEND SMS sends a text; conversations can be read.",
       "Contacts (name, number, notes) live in the shared encrypted contacts document. Open it with your own encryption key.")}
<h3>Signal messaging</h3>
<p>Requires Java 21 and <b>signal-cli</b> (section 9). Press LINK and scan the QR code on the phone (<i>Signal › Settings › Linked devices</i>). Elect up to <b>5 chats</b> to read and send in. Messages are not saved to disk. signal-cli is an unofficial client.</p>
<h3>Incoming messages and calls</h3>
<p>Wherever you are in GrayGuse, new texts and calls from the phone link and Signal appear as <b>MSG - CELLULAR MSG: (sender)</b>, <b>MSG - INCOMING CALL CELL: (sender)</b>, <b>MSG - SIGNAL APP MSG: (sender)</b> or <b>MSG - SIGNAL APP CALL: (sender)</b>, with the message tone. Signal calls cannot be answered in GrayGuse – answer on the phone.</p>
""")

M.sub("s7-5", "7.5 Image Analyse", f"""
{img("m-image-home", "Image Analyse home")}
<h3>Import image</h3>
{steps("Insert an SD card or USB drive. It appears automatically; with none inserted GrayGuse shows <b>NO REMOVABLE MEDIA FOUND</b>.",
       "Select the drive and tick the photos and videos you want.",
       "Press <b>IMPORT TO LOCAL DRIVE</b> (photos → GRAYGUSE PC › photos, videos → videos) or <b>EDIT FIRST</b>.",
       "EDIT FIRST opens the selected photos one after another. Edit, then press <b>COMPLETE</b> to save to photos › edited and open the next, or <b>SAVE ALL TO LOCAL DRIVE</b> to save this one and the rest of the queue.")}
{img("image-queue", "Edit queue (photo 2 of 3)")}
<h3>Editing</h3>
<p>Rotate, flip, crop, exposure (EV), brightness, contrast and saturation. Export as JPEG, PNG or WEBP. The original is never changed.</p>
<h3>Preview and annotate</h3>
{img("image-annotate", "Annotated photo: dots, a named line and a Shift-click chain (Night mode)")}
{table(["Action", "Result"], [
 ["Mouse wheel", "Zoom in and out around the pointer"],
 ["Drag", "Pan"],
 ["Click", "Add a dot with a label (P1, P2 …)"],
 ["Hold Shift + click, click, click …", "Chain dots joined by lines; releasing Shift ends the line at the last click"],
 ["Right-click a dot or line", "Name it or delete it"],
 ["EXPORT ANNOTATED", "Saves a copy with the marks drawn on in photos › edited"]])}
<p>Annotations are saved automatically beside the photo as <b>NAME.ggann.json</b> and reappear when the photo is opened again.</p>
<p class="small">RAW files (CR2, CR3, NEF, ARW, DNG, ORF, RAF, RW2, PEF …) open through the camera's embedded preview. Video: MP4 (H.264) and WebM.</p>
""")

M.sub("s7-6", "7.6 Lookup", f"""
{img("m-lookup", "Lookup")}
{ul("<b>Local Files</b> – procedures and reference material in GRAYGUSE PC (procedures, survival, RATEL, use grayguse). Search by name.",
    "<b>Saved Articles</b> – PDFs copied into GRAYGUSE PC › articles.",
    "<b>LLM</b> – a local AI model run from a USB stick (see below). Lookup works fully without it.")}
<h3>Preparing the AI USB stick</h3>
<pre>X:\\GRAYGUSE_AI\\
   runtime\\   all files of a llama.cpp Windows release (llama-server.exe + DLLs)
   models\\    the model, e.g. Qwen3-8B-Q4_K_M.gguf</pre>
<p>Insert the stick, open Lookup › LLM, choose the model and press START. Loading takes 1–2 minutes; replies on CPU arrive a few words per second. Press STOP RUNTIME before removing the stick. The model runs on this PC only (127.0.0.1).</p>
""")

M.sub("s7-7", "7.7 Internet Browser", f"""
<div class="two">{img("b4-browser-start", "Start page: the flashing red disclaimer and the search box")}{img("browser-insecure", "Insecure (http) page warning")}</div>
<p>The start page shows only the globe, the flashing red disclaimer <b>INSECURE DURING OPS – NOT FOR OPERATIONAL USE</b> and a box to <b>search by phrase or URL</b>. The details below are kept in this handbook.</p>
{ul("Type a search or an address and press Enter. Searches go to <b>DuckDuckGo Lite</b>, a text-only search engine without trackers.",
    "Up to <b>10 tabs</b>. Close a tab with ✕. Links that open a new tab do so inside GrayGuse; scripted pop-ups are blocked.",
    "http:// pages show a red <b>NOT SECURE</b> warning.",
    "Camera, microphone, location, notifications and pop-ups are always blocked. Only http and https pages open.",
    "Downloads go to GRAYGUSE PC › downloads and are never opened automatically.",
    "<b>KILL ALL CONNECTIONS (F3)</b> isolates the terminal. <b>CLOSE BROWSER</b> closes all tabs and wipes cookies, cache and logins.",
    "No history is kept. Session data lives in memory and is also wiped at sign-out and restart.")}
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
 ["System", "Volume, brightness, Night, mute, WLAN and Bluetooth radios, network isolation (F3) setup and ISOLATE PC, shut down / restart PC (with confirmation), EXIT GRAYGUSE. Items marked * are reserved for the Linux build."],
 ["Colour scheme", "Pick background and text/accent colours on the colour wheels. Contrast must be at least 7:1. Save named schemes; the preview shows both boxes. Only the white areas change – the primary task display and messages stay standard. Saved per user and restored at sign-in; the default returns at sign-out."],
 ["Units", "Metric or imperial."],
 ["F9–F11 keys", "Assign an action to each user key."],
 ["Users", "Admin only: create users (up to 3 more). New users receive their own key slot for shared contacts."],
 ["Companion devices", "Pair phones running GrayGuse Terminal Lite or FT1515 (PAIR A PHONE shows a one-time QR code, valid 10 minutes), see which are online, REMOVE a phone. See section 8."],
 ["System info", "Version, operating system, processor, memory, uptime, storage, and the state of each hardware adapter (simulated adapters are labelled)."]])}
<div class="two">{img("b3-scheme", "Colour scheme editor")}{img("b4-companions", "Companion devices – paired phones")}</div>
""")

M.sub("s7-10", "7.10 Medical Logs", f"""
{img("m-medical-locked", "Medical Logs – locked")}
<p>Medical Logs opens only with your <b>encryption key</b>, every time. It locks again when you leave the application, after 10 minutes idle and at sign-out. Each user sees only their own logs.</p>
{ul("<b>CASEVAC</b>: 9-line request (lines 1–9) plus mechanism, injuries, signs and treatment (MIST-AT).",
    "<b>Minor</b>: patient, date-time group, complaint, vitals, treatment, notes.",
    "Forms are a single column; the grey hints show what to enter. Logs from Beta 2 are converted automatically.",
    "<b>EXPORT PDF</b> creates an unencrypted PDF in medical › exports with [SEC=OFFICIAL - SENSITIVE MEDICAL DATA] on every page. Delete exports when no longer needed.",
    "<b>Med Info</b>: reference PDFs placed in medical › Med Info.")}
{note("warn", "WARNING.", "Medical Logs is not a certified medical-record system.")}
""")

# ---------------------------------------------------------------- 8 Companion apps
M.sec(8, "Companion apps: GrayGuse Terminal Lite and FT1515", f"""
<p>Two Android apps work with your F-TERMINAL 1515. They connect to it over the local network (WLAN or the phone's hotspot); the link is encrypted and pinned to your terminal. Full instructions are in the separate <b>GrayGuse Terminal Lite & FT1515 User Guide</b>.</p>
{table(["App", "What it does with the 1515"], [
 ["<b>GrayGuse Terminal Lite</b>", "UAV Cockpit on the phone (DJI), and the <b>bridge</b> that lets the terminal fly the aircraft (7.1); Maps Offline; Image Analyse; Office; Medical Logs that <b>sync</b> with the terminal for the same user."],
 ["<b>FT1515</b>", "A live overview of the terminal: weather and position, coms (radio type, channel, transcriptions – no audio), incoming messages, battery and UAV status. No access to user data."]])}
<div class="two">{img("b4-lite-landing", "GrayGuse Terminal Lite")}{img("b4-ft1515", "FT1515 – live terminal overview")}</div>
<h3>Pairing a phone</h3>
{steps("Install the app on the phone (section 9).",
       "Terminal: <b>SysFunc Admin › Companion devices › PAIR A PHONE</b>. A one-time code (QR) appears; it expires after 10 minutes.",
       "Phone: Lite – <b>PAIR WITH TERMINAL</b> on the sign-in screen; FT1515 – <b>PAIR WITH TERMINAL</b>. Scan the code.",
       "The phone appears in the list as ONLINE. It reconnects by itself whenever both are on the same network.")}
<h3>Signing in on Lite and syncing Medical Logs</h3>
{ul("Sign in on Lite with your <b>GrayGuse username and password</b>. The first sign-in must be while the terminal is online (it checks your password); afterwards you can sign in offline on that phone.",
    "Medical Logs on the phone opens with your <b>encryption key</b>, like on the terminal. Logs are encrypted on the phone with the same key.",
    "Press <b>SYNC WITH TERMINAL</b>: logs missing on either side are copied and the newer copy of a changed log wins. Logs travel encrypted; each user only ever sees their own logs.",
    "Remove a lost phone in SysFunc › Companion devices › REMOVE. ZEROISE on the phone wipes everything GrayGuse holds on it.")}
{note("info", "NOTE.", "F3 on the terminal disconnects all phones. Signing out on the terminal ends the phones' user sessions.")}
""")

# ---------------------------------------------------------------- 9 External setup
M.sec(9, "External setup", f"""
<p>Everything that GrayGuse uses from outside the terminal, step by step. Do these once; most need internet only during setup.</p>
<h3>F3 network isolation (all adapters)</h3>
{steps("SysFunc Admin › System › Network isolation (F3) › <b>SET UP</b>.", "Accept the Windows administrator prompt (UAC). Two protected tasks are installed.", "Test: press F3 – Ethernet, WLAN and Bluetooth go off; press F3 again – they come back.")}
<h3>WLAN scanning (Windows 11)</h3>
<p>Windows only lets apps scan for networks when <i>Settings › Privacy & security › Location</i> is on. For F3 to switch radios: <i>Settings › Privacy & security › Radios › Let apps control device radios</i> = On.</p>
<h3>Phone link (Cellular) – KDE Connect</h3>
{steps("On the Android phone install <b>KDE Connect</b> (Google Play or F-Droid).", "Connect phone and terminal to the same network.", "Coms › Cellular › PHONE LINK on; allow GrayGuse on <b>Private networks</b> when Windows Firewall asks.", "Pair from either side and accept on the other. Grant the KDE Connect app SMS and phone permissions on the phone.")}
<h3>Signal (signal-cli)</h3>
{steps("Install a 64-bit <b>Java 21</b> runtime (for example Eclipse Temurin).", "Download the latest <b>signal-cli</b> release and unzip it to <b>C:\\GRAYGUSE PC\\tools\\signal-cli</b> (so that tools\\signal-cli\\bin\\signal-cli.bat exists).", "Coms › Signal › ENABLE › LINK; on the phone: Signal › Settings › Linked devices › + and scan the code.", "Elect up to 5 chats.")}
<h3>Street map and terrain packs</h3>
{steps("Open the installed resources › map-pack folder and run <b>BUILD-MAP-PACK.cmd</b> (internet needed; several GB; can take hours).", "The pack is written to GRAYGUSE PC › NAV › maps (map) and NAV › elevation (terrain). Maps picks it up automatically.", "For GrayGuse Lite, copy the .pmtiles file to the phone's micro-SD card.")}
<h3>NSW satellite imagery</h3>
{steps("Start <b>GrayGuse Imagery Downloader</b> (it can run while GrayGuse is open).", "Choose the destination folder (a large drive, for example D:\\NSW-IMAGERY – 55–110 GB).", "Press TEST, then FULL. It resumes after interruptions; UPDATE refreshes changed tiles later.", "In GrayGuse: Maps › Map packs › set the imagery folder.")}
<h3>Local AI (Lookup › LLM)</h3>
{steps("On a USB stick create GRAYGUSE_AI\\runtime and GRAYGUSE_AI\\models.", "Unzip a Windows <b>llama.cpp</b> release (all files) into runtime (right-click the zip › Properties › Unblock first).", "Copy a GGUF model (for example Qwen3-8B-Q4_K_M.gguf) into models.", "Insert the stick; Lookup › LLM detects it.")}
<h3>Speech model (radio transcription)</h3>
{steps("Coms › any band › right panel › Radio interface › USB RADIO.", "Press <b>DOWNLOAD SPEECH MODEL</b> (148 MB, once, internet needed). The status shows READY – ggml-base.en.bin.", "Offline alternative: copy a whisper.cpp model file (ggml-*.bin) into GRAYGUSE PC › tools › whisper.", "If transcription reports a missing Visual C++ runtime, install Microsoft's <b>vc_redist.x64.exe</b> (Visual C++ 2015–2022 Redistributable).")}
<h3>USB radio (Baofeng)</h3>
{steps("Get a USB radio interface with PTT for your radio, for example <b>Digirig Mobile</b> with the K1 (Kenwood-type) cable used by most Baofeng handhelds.", "Plug it in; Windows installs the USB sound card and the serial port (CP210x) by itself.", "Set the radio: VOX off; volume about half; the channel you want.", "Coms › right panel › Radio interface › USB RADIO › choose the interface for audio IN and OUT › CONNECT.", "Do a radio check with another station and adjust squelch and the radio's volume.")}
<h3>DJI aircraft (UAV Cockpit and GrayGuse Lite)</h3>
{table(["You need", "Notes"], [
 ["A DJI aircraft supported by DJI Mobile SDK v5", "DJI Mini 3 / Mini 3 Pro / Mini 4 Pro, Mavic 3 Enterprise, Matrice 4 / 30 / 300 / 350 / 400 series. The original Mavic Pro and consumer Mavic 3 / Air 3 are not supported."],
 ["Its DJI remote controller", "A standard controller with the phone plugged in by USB, or a DJI RC Plus (Enterprise) running GrayGuse Lite."],
 ["An Android phone (Android 10+)", "With GrayGuse Terminal Lite installed."],
 ["A DJI developer App Key", "Free at developer.dji.com, bound to the app package au.grayguse.terminallite (built into your copy of Lite)."]])}
{steps("Update the aircraft and controller firmware with DJI's own app and fly once with it (activation, compass calibration, no-fly-zone database).",
       "Set the aircraft's failsafe to <b>Return to Home</b> and a safe RTH altitude in the DJI app.",
       "Connect the phone to the controller, open GrayGuse Lite and allow the USB accessory. Lite › UAV shows the aircraft model when connected (the first connection needs internet for DJI registration).",
       "To fly from the terminal: Lite › UAV › LINK TO TERMINAL and scan the code from UAV Cockpit › CONNECT UAV (7.1).",
       "Thermal mod: a camera that is not part of the DJI aircraft is a separate video source; R switches to it when fitted. Payload drop: the T key pulses the aircraft's bottom light, which is how common Mini drop rigs are triggered.")}
<h3>Practising without an aircraft</h3>
<p>The simulated bridge (tools › uav-sim in the source package) pairs like Lite and flies a simulated aircraft, always labelled SIMULATED: <code>node tools/uav-sim/bridge-sim.cjs '&lt;pairing text under the QR&gt;'</code>.</p>
<h3>Installing GrayGuse Terminal Lite and FT1515</h3>
{steps("Copy the APK files to the phone (USB, or download).", "Allow installing apps from that source when Android asks.", "Open the app; allow location (maps), camera (QR codes) and, for Lite, the USB accessory.", "Optional: Settings › ALLOW SCREEN LOCK so ZEROISE can also lock the phone.")}
""")

# ---------------------------------------------------------------- 8 Files
M.sec(10, "Your files and data", f"""
<h3>GRAYGUSE PC folder</h3>
{table(["Folder", "Contents"], [
 ["downloads", "Browser downloads"], ["use grayguse", "Guides for using the terminal"], ["RATEL, procedures, survival", "Reference material for Lookup"],
 ["NAV › maps / elevation / routes", "Map packs, terrain, saved routes, POIs, weather cache"],
 ["medical › logs / exports / Med Info", "Encrypted logs, PDF exports, reference PDFs"],
 ["photos (› edited), videos", "Imported and edited media, annotations (.ggann.json)"],
 ["office (› notes)", "Notes, calculations, timers, calendar, encrypted contacts"],
 ["articles", "Saved articles (PDF)"], ["tools", "Optional tools such as signal-cli"]])}
<h3>Program data and logs</h3>
{table(["Location", "Contents"], [
 ["%APPDATA%\\GrayGuse", "Users (password hashes and wrapped keys only), settings, per-user preferences, phone-link and Signal identities"],
 ["%LOCALAPPDATA%\\GrayGuse\\logs", "Daily diagnostic logs (grayguse-YYYY-MM-DD.log). No passwords or keys are logged."]])}
<h3>How your data is protected</h3>
{ul("Passwords are stored only as salted scrypt hashes.",
    "Each user has a random data key, locked with that user's encryption key. Medical logs use AES-256-GCM with this key.",
    "Shared contacts use a random shared key with one key slot per user.",
    "Notes, routes, photos and timers are ordinary files – protect the PC itself (BitLocker or the Linux build's disk encryption).",
    "Backups: copy C:\\GRAYGUSE PC and %APPDATA%\\GrayGuse to encrypted media.")}
""")

# ---------------------------------------------------------------- 9 Troubleshooting
tr = [
 ["GrayGuse runs in Task Manager but no window appears", "A hidden earlier copy holds the single-instance lock, or the graphics driver does not paint.", "End all GrayGuse tasks and start again. Use the <b>GrayGuse (safe graphics)</b> shortcut. From 0.3.1 the window always shows within 8 s. Send the log to support."],
 ["GrayGuse will not start while the Imagery Downloader runs (Beta 3)", "Both programs shared one “one copy only” lock.", "Fixed in Beta 4 – both run together. With older versions, close the downloader first."],
 ["UAV: phone cannot link to the terminal", "Different networks, firewall, or an old code.", "Same WLAN or the phone's hotspot; allow GrayGuse on Private networks (ports 18450–18460); press NEW CODE and scan again."],
 ["UAV: keys do nothing", "Keyboard control off, or another app on screen, or a text field has focus.", "Right panel › KEYBOARD CONTROL: ON; stay in UAV Cockpit; click the video area."],
 ["UAV: Lite says DJI REGISTRATION FAILED", "No internet on first start, or the DJI App Key does not match.", "Connect the phone to the internet once; check the key for au.grayguse.terminallite."],
 ["UAV: no video on the terminal", "Phone sends frames only while the bridge is on.", "Check Lite › UAV shows the aircraft; re-link the terminal. Video is reduced (about 4 frames/s) to save bandwidth."],
 ["Radio: PTT N/A", "No USB serial port found.", "Reconnect the interface; install the CP210x driver if Windows did not; CONNECT again."],
 ["Radio: nothing received", "Squelch too high, or wrong audio input.", "Lower the squelch until the meter turns green on a transmission; choose the interface under Radio audio IN."],
 ["Radio: transcription says SPEECH MODEL missing", "Model not downloaded.", "DOWNLOAD SPEECH MODEL (section 9)."],
 ["Radio: VISUAL C++ RUNTIME MISSING", "Windows lacks the Visual C++ 2015–2022 runtime.", "Install Microsoft vc_redist.x64.exe."],
 ["Companion phone does not connect", "Code expired or used, different network, firewall.", "PAIR A PHONE for a new code (valid 10 min, one use); same network; allow ports 18470–18480 on Private networks."],
 ["Lite: sign-in says USER NOT FOUND ON THIS PHONE", "First sign-in on a phone needs the terminal.", "Connect to the terminal and sign in once; afterwards offline sign-in works."],
 ["Terminal went to sleep at 5 %", "Battery critical.", "Connect AC power and wake the terminal; work in progress is kept but unsaved changes may be lost."],
 ["Portable version takes long to start", "The portable exe unpacks ~100 MB on every start; heavy disk use (e.g. imagery download) slows it.", "Use the installer version."],
 ["Windows SmartScreen blocks the installer", "The beta is not code-signed.", "More info › Run anyway."],
 ["F-keys change volume or brightness instead", "Fn-Lock is off.", "Engage Fn-Lock on the keyboard or in the BIOS."],
 ["F-keys do nothing", "GrayGuse does not have focus.", "Click inside GrayGuse. Ctrl+Alt+Del and Windows-key combinations cannot be blocked."],
 ["GrayGuse closed after sign-in attempts", "Three incorrect attempts (beta behaviour).", "Restart GrayGuse – the counter resets. Check username spelling and Caps Lock."],
 ["Forgotten password or encryption key", "Neither can be recovered.", "The admin can create a new user. Data encrypted only for the lost key is unrecoverable."],
 ["Map area is blank or black", "No WebGL on this PC.", "Start with the <b>safe graphics</b> shortcut."],
 ["No satellite imagery", "Imagery folder not set, download incomplete, or outside NSW.", "Maps › Map packs › set folder; check the tile count; finish the download with the Imagery Downloader (it resumes)."],
 ["Weather shows CACHED", "No internet or F3 engaged.", "Reconnect, release F3, press refresh."],
 ["F3 leaves Ethernet connected", "Isolation tasks not installed.", "SysFunc › System › Network isolation › SET UP (administrator prompt once)."],
 ["F3 reports ‘WLAN: NOT CONTROLLABLE’ / ‘BT: NOT CONTROLLABLE’", "Windows does not let apps control radios.", "Settings › Privacy & security › Radios › Let apps control device radios: On."],
 ["WLAN list empty / location message", "Windows 11 requires Location services for Wi-Fi scans.", "Turn on Location services."],
 ["WLAN shows ‘unavailable’", "Non-English Windows display language.", "Use English (Windows) as the display language for the beta."],
 ["Phone does not appear in Cellular", "Different network, firewall, or protocol mismatch.", "Same network; allow Private networks in Windows Firewall; use CONNECT BY IP; update KDE Connect on the phone."],
 ["SMS list empty", "KDE Connect lacks SMS permission on the phone.", "Grant SMS permission to KDE Connect in Android settings."],
 ["SIGNAL-CLI NOT INSTALLED", "signal-cli or Java 21 missing.", "Install Java 21; place signal-cli in GRAYGUSE PC › tools › signal-cli."],
 ["Signal link fails", "signal-cli out of date.", "Install the latest signal-cli release and link again."],
 ["LLM: no USB detected", "Folder layout wrong.", "Use X:\\GRAYGUSE_AI\\runtime and \\models exactly; unblock the llama.cpp zip before unzipping."],
 ["LLM: RUNTIME STOPPED", "Stick removed or not enough memory.", "Reinsert; close other programs; 8 GB free RAM is needed for Qwen3-8B."],
 ["NO REMOVABLE MEDIA FOUND with a card inserted", "Card reader is internal and reports as a fixed disk, or the card is not formatted.", "Check the card in File Explorer; use a USB card reader."],
 ["Video will not play", "Unsupported codec (HEVC/H.265, many MOV).", "Convert to MP4 (H.264) or WebM."],
 ["RAW photo opens small", "Camera stores a small embedded preview.", "Export JPEG from the camera or use a newer camera setting."],
 ["Brightness ‘NOT SUPPORTED ON THIS DISPLAY’", "External monitor without WMI brightness.", "Use the monitor's own buttons."],
 ["Annotations not saved", "Photo is on removable media.", "Import the photo first; annotations are saved beside photos in GRAYGUSE PC."],
 ["Browser page will not load", "F3 engaged, no internet, or the address is not http/https.", "Release F3; check the connection; type a web address."],
 ["Contacts ask for setup again", "Shared contacts were not set up.", "Admin: complete SET UP SHARED CONTACTS with the admin key."],
]
M.sec(11, "Troubleshooting", f"""
{table(["Symptom", "Likely cause", "Remedy"], tr, "trouble")}
<h3>Contacting support</h3>
<p>Before contacting support, note the S/N, the software version (SysFunc › System info) and what you did. Attach the day's log from <b>%LOCALAPPDATA%\\GrayGuse\\logs</b>. Logs contain no passwords or keys.</p>
<p>Web: <b>{WEB}</b> · Email: <b>{SUPPORT}</b></p>
""")

# ---------------------------------------------------------------- 10 Care
M.sec(12, "Care, updates and maintenance", f"""
{ul("<b>Updates:</b> install a new version over the old one with the installer. Your users and GRAYGUSE PC are kept.",
    "<b>Imagery pack:</b> run the Imagery Downloader and press UPDATE to refresh changed tiles.",
    "<b>Backups:</b> regularly copy C:\\GRAYGUSE PC and %APPDATA%\\GrayGuse to encrypted removable media.",
    "<b>Housekeeping:</b> delete medical PDF exports and downloads you no longer need; empty the photos › edited folder after transfer.",
    "<b>Power:</b> use SysFunc › Shut down PC / Restart PC; GrayGuse closes its files cleanly first.",
    "<b>Removing:</b> Start › GrayGuse › Uninstall GrayGuse. C:\\GRAYGUSE PC is kept; delete it manually only after backing up.")}
<h3>Before deployment checklist</h3>
{table(["✓", "Check"], [["☐", "Signed in as each user; encryption keys verified (open Medical Logs)."], ["☐", "Shared contacts set up; phone paired."], ["☐", "Network isolation installed; F3 tested off and on."], ["☐", "Map pack and imagery folder present; Maps shows imagery."], ["☐", "Fn-Lock engaged; F1–F12 tested."], ["☐", "AI USB stick tested (if used)."], ["☐", "Backup taken."]], "narrow")}
""")

# ---------------------------------------------------------------- 11 Specs
M.sec(13, "Specifications", table(["Item", "Specification"], [
 ["Model", "GrayGuse F-TERMINAL 1515"], ["Software version", f"{VER} (Windows Beta 4)"], ["S/N · ARN · NSN", f"{SN} · {ARN} · {NSN}"],
 ["Platform", "Windows 10/11 x64 (beta); dedicated Linux field build (planned)"], ["Application runtime", "Electron 44 (Chromium), React 19"],
 ["Interface font", "Natural Mono (slashed zero)"], ["Display modes", "Normal, Night (red monochrome), Quiet (blank), user colour schemes ≥ 7:1 contrast"],
 ["Users", "1 admin + up to 3 users"], ["Encryption", "scrypt password hashing; AES-256-GCM data; per-user key slots"],
 ["Maps", "MapLibre GL, PMTiles; MGRS/UTM grid; WMM magnetic declination"], ["Imagery", "NSW Spatial Services: 4 m (z0–15), 0.25 m (z16–19) region; ~3.7 million tiles"],
 ["Radio (simulated)", "UHF CH1–80, VHF, HF; PTT WAIT 0.5 s, tail 0.3 s; Morse 700 Hz sidetone"],
 ["Phone link", "KDE Connect protocol v7, UDP 1716, TCP 1716–1764, mutual TLS"],
 ["UAV link", "TLS WebSocket, ports 18450–18460, certificate pinned via QR; stick stream 10 Hz; hover after 0.5 s silence"],
 ["Companion link", "TLS WebSocket, ports 18470–18480, one-time pairing code, per-device token"],
 ["Radio interface", "USB audio + serial RTS PTT (e.g. Digirig); squelch-detected receive"],
 ["Transcription", "whisper.cpp, English base model (ggml-base.en), on the terminal"],
 ["Battery guard", "Warnings 25/15/10 %, sleep countdown 15 s at 5 %"], ["Messaging", "Signal via signal-cli (≤ 5 chats)"],
 ["Browser", "≤ 10 tabs, in-memory session, DuckDuckGo Lite search"], ["Local AI", "llama.cpp llama-server, 127.0.0.1:18427; GGUF models from USB"],
 ["Tones", "Input, alert, error, message"]]))

# ---------------------------------------------------------------- 12 Legal
M.sec(14, "Legal information", f"""
<h3>Copyright</h3>
<p>© 2026 GrayGuse F-Devices. All rights reserved. GrayGuse F-TERMINAL 1515 software, interface design, artwork and this handbook are protected by copyright. No part may be reproduced or distributed without written permission, except as permitted by law.</p>
<h3>Trade marks</h3>
<p>GrayGuse, F-TERMINAL and the GrayGuse chevron logo are trade marks of GrayGuse F-Devices. Windows is a trade mark of Microsoft Corporation. Android is a trade mark of Google LLC. Signal is a trade mark of Signal Technology Foundation. KDE is a trade mark of KDE e.V. All other marks belong to their respective owners. Their use does not imply endorsement; GrayGuse is not affiliated with these organisations.</p>
<h3>Beta software – no warranty</h3>
<p>This beta is provided for evaluation “as is”, without warranty of any kind, express or implied, including fitness for a particular purpose, to the extent permitted by law. Nothing in this notice excludes rights you may have under the Australian Consumer Law. GrayGuse F-Devices is not liable for loss of data, loss of profit or consequential loss arising from use of the beta. The software is not for commercial use at this stage.</p>
<h3>Not certified for operational, navigational, aviation or medical use</h3>
<p>Maps, routes, headings, weather, UAV displays, radio functions, medical forms and AI answers are aids only and may be incomplete, out of date or wrong. Always use approved primary systems and procedures.</p>
<h3>Privacy</h3>
<p>GrayGuse stores data only on the terminal. It sends map positions to Open-Meteo when you request weather online, downloads imagery tiles from NSW Spatial Services when you run the downloader, and exchanges data with services you connect (phone, Signal, web sites). It does not send usage data to GrayGuse F-Devices.</p>
<h3>Map and data attributions</h3>
{ul("Satellite imagery © State of New South Wales (Spatial Services, a business unit of the Department of Customer Service NSW), licensed under CC BY 4.0.",
    "Street map data © OpenStreetMap contributors (ODbL), map tiles via Protomaps.",
    "Base map: Natural Earth (public domain). Terrain: AWS/Mapzen terrain tiles (various open licences).",
    "Weather and elevation: Open-Meteo.com (CC BY 4.0). Magnetic model: NOAA World Magnetic Model.")}
<h3>Open-source software</h3>
<p>GrayGuse includes the following open-source components, used under their licences: Electron (MIT), React (MIT), Zustand (MIT), MapLibre GL JS (BSD-3-Clause), PMTiles (BSD-3-Clause), pdf.js (Apache-2.0), proj4js (MIT), mgrs (MIT), geomagnetism (Apache-2.0), node-qrcode (MIT), Inter typeface (SIL OFL 1.1), Natural Mono typeface © 2024 Vasily Draigo, derived from Noto Sans Mono © 2022 The Noto Project Authors (SIL OFL 1.1). Separately installed programs keep their own licences: llama.cpp (MIT), Qwen3 models (Apache-2.0), signal-cli (GPL-3.0), KDE Connect (GPL). GrayGuse implements the KDE Connect protocol for interoperability. Beta 4 adds: whisper.cpp (MIT) and the Whisper base.en model (MIT, OpenAI), ws (MIT), scrypt-js (MIT), all-the-cities (MIT) with GeoNames data (CC BY 4.0), Capacitor (MIT), OkHttp (Apache-2.0) and the DJI Mobile SDK (DJI SDK licence – used under DJI's developer terms).</p>
<h3>Drones and radio</h3>
<p>DJI is a trade mark of SZ DJI Technology Co., Ltd.; GrayGuse is not affiliated with DJI. Operate aircraft under CASA rules (registration, operator accreditation, standard operating conditions such as 120 m height, visual line of sight, away from people and controlled airspace unless authorised). Some government and defence organisations restrict DJI equipment – check your organisation's policy. Radio transmission requires the appropriate ACMA licence for the band; equipment must be approved for the service you use.</p>
<h3>Identifiers and addresses</h3>
<p class="small">The serial number, ARN, NSN, web address and support e-mail shown in this handbook are illustrative placeholders for the beta programme. They are not registered with any national codification bureau or government register and may not be active.</p>
""")

# ---------------------------------------------------------------- 13 Contributors
M.sec(15, "Contributors", f"""
<div class="contrib">
<div><b>Max Raguse</b><span>Founder, product owner and concept and interface designer. Defined the GrayGuse field-terminal concept, application suite, function-key scheme, visual identity and operational requirements; tested every beta on real hardware.</span></div>
<div><b>Claude</b> (AI model by Anthropic)<span>Software engineering: architecture, application code, encryption, phone-link and messaging integration, maps and imagery tooling, installer, automated tests, technical documentation and this handbook – working to the founder's specification and decisions.</span></div>
</div>
<h3>Acknowledgements</h3>
<p>NSW Spatial Services for open imagery; the OpenStreetMap, Protomaps, MapLibre, Electron, llama.cpp, KDE Connect and signal-cli communities; Vasily Draigo for Natural Mono; and everyone who reported issues during the beta.</p>
<h3>Document information</h3>
{table(["", ""], [["Title", "GrayGuse F-TERMINAL 1515 Owner's Handbook"], ["Applies to", f"Software {VER} (Windows Beta 4)"], ["Issue", ISSUE], ["Language", "English (Australian)"]], "narrow")}
""")

# ---------------------------------------------------------------- 14 Service record
M.sec(16, "Service record and notes", table(["Date", "Version installed / service performed", "By", "Initials"], [["", "", "", ""]] * 12, "record") + "<h3>Notes</h3>" + "<div class='lines'></div>")


if __name__ == "__main__":
    M.build()
