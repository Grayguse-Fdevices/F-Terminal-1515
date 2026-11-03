#!/usr/bin/env python3
"""Builds the GrayGuse F-TERMINAL 1515 Owner's Handbook (HTML -> PDF via Chromium, two passes for the contents)."""
import json, os, re, subprocess, sys, html

HB = os.path.dirname(os.path.abspath(__file__))
VER = "0.3.1-beta.3"
ISSUE = "Issue 1 · 03 NOV 2026"
SN = "GG-1515-W3B-000001"
ARN = "ARN 1515-0301-GG"
NSN = "7010-66-151-5153"
WEB = "www.grayguse-fdevices.com.au"
SUPPORT = "support@grayguse-fdevices.com.au"

def img(name, cap, w="100%"):
    return f'<figure><img src="img/{name}.jpg" style="width:{w}"><figcaption>{cap}</figcaption></figure>'

def table(head, rows, cls=""):
    h = "".join(f"<th>{c}</th>" for c in head)
    b = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f'<table class="{cls}"><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table>'

def note(kind, title, body):
    return f'<div class="note {kind}"><b>{title}</b> {body}</div>'

def steps(*items):
    return "<ol class='steps'>" + "".join(f"<li>{i}</li>" for i in items) + "</ol>"

def ul(*items):
    return "<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>"

def kbd(k):
    return f'<span class="kbd{" red" if k == "F12" else ""}">{k}</span>'

S = []  # (id, title, html)
def sec(num, title, body):
    S.append((f"s{num}", f"{num}. {title}", body))

# ---------------------------------------------------------------- 1 Safety
sec(1, "Important safety and security notices", f"""
<p>Read this handbook before you use your GrayGuse F-TERMINAL 1515. Keep it with the terminal. Notices in this handbook use the following signal words:</p>
{table(["Signal word", "Meaning"], [
 ['<span class="sig warn">WARNING</span>', "A situation that could lead to loss of data, compromise of information or unsafe decisions if it is ignored."],
 ['<span class="sig caution">CAUTION</span>', "A situation that could cause the terminal or a function to behave unexpectedly."],
 ['<span class="sig info">NOTE</span>', "Helpful information or a beta limitation."]])}
{note("warn", "WARNING – BETA SOFTWARE.", "This is Beta 3 of a prototype. It is not certified for operational, navigational, aviation or medical use. Always carry and use approved primary equipment and procedures.")}
{note("warn", "WARNING – THREE INCORRECT SIGN-IN ATTEMPTS.", "Three failed sign-ins end GrayGuse. In the field version this triggers zeroisation. In this beta the program closes and the counter resets when it is restarted – no data is deleted.")}
{note("warn", "WARNING – ENCRYPTION KEYS CANNOT BE RECOVERED.", "Medical logs and shared contacts are encrypted with your encryption key. If every key holder forgets their key, the data is permanently unreadable. GrayGuse never stores or displays keys or passwords.")}
{note("warn", "WARNING – INTERNET BROWSER IS INSECURE DURING OPERATIONS.", "Use it only when the tactical situation permits. Press F3 at any time to isolate the terminal.")}
{note("caution", "CAUTION – SIMULATED HARDWARE.", "In this beta, radio transmission, UAV control and satellite reception are not connected to real hardware. Simulated functions are always labelled SIMULATED, PLACEHOLDER or NOT CONNECTED. GrayGuse never reports a simulated link as real.")}
{note("caution", "CAUTION – ZEROISE IS NOT ACTIVE IN THIS BETA.", "The F12 zeroise workflow signs you out only. It does not wipe the computer.")}
{note("info", "NOTE – LOCAL AI.", "Answers from the optional local language model (Lookup › LLM) can be wrong. Use them for reference only, never as the sole basis for a decision.")}
<h3>Security markings</h3>
<p>Notes, logs and routes created by GrayGuse carry the marking <b>[SEC=OFFICIAL]</b>. Medical items carry <b>[SEC=OFFICIAL - SENSITIVE MEDICAL DATA]</b>. Handle printed or exported material according to your organisation's rules.</p>
""")

# ---------------------------------------------------------------- 2 About
sec(2, "About your terminal", f"""
<p>GrayGuse F-TERMINAL 1515 is a tactical suite of field applications under one program. The Windows 10/11 beta establishes the interface, applications, data formats and hardware interfaces. The final product runs as the primary application of a dedicated Linux field laptop and starts automatically when the laptop boots.</p>
<h3>Application suite</h3>
{table(["Application", "Purpose", "Beta 3 status"], [
 ["Landing page", "Launcher, status, sign-in information", "Complete"],
 ["UAV Cockpit", "Live video feed and drone controls", "Interface only – <i>no drone connection</i>"],
 ["Maps Offline + Weather", "Offline maps, NSW satellite imagery, POIs, routes, weather", "Complete; GPS and weather-sensor connection points ready"],
 ["SatSystem", "Satellite systems viewer", "Placeholder"],
 ["Coms", "Radio UHF/VHF/HF, WLAN, Ethernet, Bluetooth, Cellular (phone link), Signal", "Radio simulated; networks, phone link and Signal live"],
 ["Image Analyse", "Import, view, annotate, edit and export photos (incl. RAW) and video", "Complete"],
 ["Lookup", "Local procedures, saved articles, local AI (LLM) from USB", "Complete"],
 ["Internet Browser", "Basic private browser, max. 10 tabs, no history", "Complete – <i>insecure during operations</i>"],
 ["Office", "Notes, scientific calculator, stopwatch/countdowns, calendar", "Complete"],
 ["SysFunc Admin", "Settings, users, colour schemes, keys, isolation, power", "Complete (Linux-only items marked *)"],
 ["Medical Logs", "Encrypted CASEVAC (9-line + MIST-AT) and minor logs, PDF export", "Complete – not a certified medical record"]])}
<h3>What you receive</h3>
{ul("<b>GrayGuse-F-TERMINAL-" + VER + "-Setup-x64.exe</b> – assisted installer (recommended).",
    "<b>GrayGuse-F-TERMINAL-" + VER + "-portable-x64.exe</b> – runs without installing (slower to start: it unpacks itself each time).",
    "<b>GrayGuse Imagery Downloader</b> – separate program that downloads and updates the NSW satellite imagery pack.",
    "This handbook, plus the logo and icon artwork.")}
<h3>Terminal identification</h3>
<p>Your terminal's model, software version, serial number (S/N), asset reference (ARN) and NATO Stock Number (NSN) are on the identification plate opposite the contents. Quote them when you contact support.</p>
""")

# ---------------------------------------------------------------- 3 Install
sec(3, "Installation and first start", f"""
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
sec(4, "Signing in and out", f"""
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
sec(5, "The GrayGuse interface", f"""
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
 ["Red", "Warning or error (e.g. COMS KILLED, IMPORT FAILED)"]])}
<h3>Tones</h3>
<p>The built-in speaker uses only three tones: <b>input</b> (key/confirm), <b>alert</b> (attention) and <b>error</b>. If an error happens while you hold a key – for example holding F4 with no channel selected – the error tone sounds for as long as you hold the key. Coms, the browser and video playback use normal audio.</p>
<h3>Countdown alerts</h3>
<p>When an Office countdown ends, a message with an <b>ACK</b> button appears and the alert tone repeats every 2 seconds until you press ACK (silent in Night and Quiet). A countdown pinned to the banner flashes red/black; other countdowns alert in the bottom-right corner.</p>
{img("b3-countdown-alert", "Office timer pinned to the banner", "85%")}
""")

# ---------------------------------------------------------------- 6 F keys
fk = [
 ["Quiet", "F1", "Speaker and screen ‘X’", "Toggles screen and speakers off and on. The screen goes black and GrayGuse mutes. While Quiet is on only F1, F3 and F12 act. Pauses supported actions.", "The backlight is not switched off (Windows wakes the screen on input). No drone to hold."],
 ["Night", "F2", "Crescent moon", "Red monochrome filter; brightness to 50 % and volume to 20 % unless already lower; ‘HEADPHONES RECOMMENDED’ for 2 s. GrayGuse starts in Night mode.", "Brightness only on displays that support it. Levels are not raised again when Night is turned off."],
 ["Coms disconnect", "F3", "Globe with ‘X’", "Isolates the terminal: all network adapters off (after the one-time setup), Bluetooth off, phone link, Signal, browser and all GrayGuse links stopped. Press again to restore exactly the previous state.", "Also available as SysFunc › ISOLATE PC and Browser › KILL ALL CONNECTIONS. UAVs may be abandoned in the field version."],
 ["PTT", "F4", "‘PTT’", "Hold to talk on the selected channel. ‘PTT WAIT’ for 0.5 s, then transmit; 0.3 s tail after release.", "Coms must have a channel selected; otherwise the error tone holds. Transmission is simulated."],
 ["UAV Cockpit", "F5", "Drone", "Jumps to UAV Cockpit; continues from its previous state.", "Interface only in beta."],
 ["Maps Offline", "F6", "N-E-S-W diamond", "Jumps to Maps; continues from its previous state.", ""],
 ["Lookup", "F7", "Question mark", "Jumps to Lookup; continues from its previous state.", ""],
 ["Office", "F8", "‘Aa’", "Jumps to Office; continues from its previous state.", ""],
 ["User key 1", "F9", "‘KEY1’", "User-defined action.", "Assign in SysFunc › F9–F11 keys."],
 ["User key 2", "F10", "‘KEY2’", "User-defined action.", "As above."],
 ["User key 3", "F11", "‘KEY3’", "User-defined action.", "As above."],
 ["Zeroise / sign out", "F12", "Red key", "Press: sign out (press again to confirm). Hold 3 s: zeroise screen with a fast siren and flashing red label; press F12 once to confirm, ESC to cancel.", "Beta: zeroise signs out only – nothing is deleted. Siren silent in Night, Quiet or when muted."],
]
sec(6, "Function keys", f"""
<p>The function keys work everywhere in GrayGuse while it has focus, including inside text fields and browser tabs. No other actions may be assigned to them, except F9–F11.</p>
{table(["Function", "Key", "Symbol", "What it does", "Notes (Beta 3)"], [[a, kbd(k), s, d, n] for a, k, s, d, n in fk], "fkeys")}
<p class="small">Jumping between applications pauses the one you leave and holds its state in memory; jumping back continues it. Connections are held but not altered. Zeroising cannot be undone – in the field version, return the terminal to GrayGuse via OPSEC systems.</p>
{note("caution", "CAUTION – Fn KEY.", "Many laptops send media functions (volume, brightness) from the F-keys unless Fn or Fn-Lock is engaged. Set Fn-Lock (keyboard or BIOS) for field use.")}
<div class="two">{img("m-quiet", "F1 Quiet – screen black")}{img("m-f12-zeroise", "F12 held 3 s – zeroise confirmation")}</div>
""")

# ---------------------------------------------------------------- 7 Apps
sec(7, "Using the applications", "")

S.append(("s7-1", "7.1 UAV Cockpit", f"""
{img("uav-connect", "UAV Cockpit (shown in Night mode)")}
<p>The cockpit shows the video area, heads-up display (speed in <b>knots</b>, altitude in <b>feet</b>, vertical speed in ft/min, QNH in <b>hPa</b>) and status. Press <b>CONNECT UAV</b> in the right panel to see the link status. In Beta 3 it shows <b>LINK: NOT CONNECTED</b> and <b>WARNING: PLACEHOLDER INFO</b>: no drone commands are sent and no telemetry is invented.</p>
"""))

S.append(("s7-2", "7.2 Maps Offline + Weather", f"""
{img("m-maps-home", "Maps home")}
<p>Maps works without internet. It uses the built-in base map, an optional NSW/QLD street map pack, terrain and the NSW satellite imagery pack.</p>
<h3>Explore and POIs</h3>
{ul("Drag to pan, scroll to zoom. The readout shows the grid reference (MGRS) and latitude/longitude under the map centre.",
    "<b>Click the map to add a point of interest (POI).</b> Name it and press SAVE. Its elevation is added from terrain data.",
    "The <b>grid</b> button cycles GR (MGRS) rulers, LAT/LONG rulers and OFF. The grid follows the UTM zone at the map centre.",
    "Click the <b>compass rose</b> (with degrees) to face north again.",
    "Base and hybrid buttons switch between satellite imagery and the street map and overlay labels (hybrid is off by default). Imagery replaces the street map in NSW; QLD shows the street map.")}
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
<p>SysFunc › Units switches between metric and imperial (mi, ft, mph, °F, wind in mph). Aviation units in UAV Cockpit stay kt/ft/hPa.</p>
<h3>Map packs and satellite imagery</h3>
{ul("<b>Street map / terrain:</b> run <b>BUILD-MAP-PACK.cmd</b> (in the installed resources › map-pack folder). Full detail is several GB and can take hours.",
    "<b>Satellite imagery (NSW Spatial Services):</b> 4 m detail to 250 km inland plus 0.25 m detail from 15 km south of Grafton to the QLD border. Download it with the <b>GrayGuse Imagery Downloader</b> (TEST first, then FULL; resumes automatically, UPDATE refreshes changed tiles).",
    "In <b>Maps › Map packs</b> set the imagery folder (for example D:\\NSW-IMAGERY). The status line shows the tiles found.")}
"""))

S.append(("s7-3", "7.3 SatSystem", """
<p>SatSystem is reserved for the satellite systems viewer. In Beta 3 it shows a placeholder. Satellite reception and tracking require the field hardware and are not part of this beta.</p>
"""))

S.append(("s7-4", "7.4 Coms", f"""
<div class="two">{img("m-coms-select", "Coms – radio type")}{img("b2-coms-uhf", "UHF tuner with push to talk (Night mode)")}</div>
<p>The right panel lists the connections: <b>Radio UHF/VHF/HF, WLAN, Cellular, Ethernet, Bluetooth, Signal messaging</b>.</p>
<h3>Radio (simulated)</h3>
{ul("Choose UHF (CH1–80), VHF (by MHz) or HF (free kHz and marine presets). Emergency channels are shown in red.",
    "Hold <b>PUSH TO TALK</b> or {0}. The panel shows ‘PTT WAIT’ then transmit. Every line is labelled SIMULATED – there is no transmission.".format(kbd("F4")),
    "Morse: type text, send it (sidetone 700 Hz), and translate received Morse. The receiver is a simulated loopback in this beta.",
    "EXPORT / UPDATE NOTE saves the log as an Office note named BAND-TOKEN-DATE-TIME-USERn.")}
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
<p>Requires Java 21 and <b>signal-cli</b> in GRAYGUSE PC › tools › signal-cli. Press LINK and scan the QR code on the phone (<i>Signal › Settings › Linked devices</i>). Elect up to <b>5 chats</b> to read and send in. Messages are not saved to disk. signal-cli is an unofficial client.</p>
"""))

S.append(("s7-5", "7.5 Image Analyse", f"""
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
"""))

S.append(("s7-6", "7.6 Lookup", f"""
{img("m-lookup", "Lookup")}
{ul("<b>Local Files</b> – procedures and reference material in GRAYGUSE PC (procedures, survival, RATEL, use grayguse). Search by name.",
    "<b>Saved Articles</b> – PDFs copied into GRAYGUSE PC › articles.",
    "<b>LLM</b> – a local AI model run from a USB stick (see below). Lookup works fully without it.")}
<h3>Preparing the AI USB stick</h3>
<pre>X:\\GRAYGUSE_AI\\
   runtime\\   all files of a llama.cpp Windows release (llama-server.exe + DLLs)
   models\\    the model, e.g. Qwen3-8B-Q4_K_M.gguf</pre>
<p>Insert the stick, open Lookup › LLM, choose the model and press START. Loading takes 1–2 minutes; replies on CPU arrive a few words per second. Press STOP RUNTIME before removing the stick. The model runs on this PC only (127.0.0.1).</p>
"""))

S.append(("s7-7", "7.7 Internet Browser", f"""
<div class="two">{img("m-browser-start", "Private browsing start page")}{img("browser-insecure", "Insecure (http) page warning")}</div>
{ul("Type a search or an address and press Enter. Searches go to <b>DuckDuckGo Lite</b>.",
    "Up to <b>10 tabs</b>. Close a tab with ✕. Links that open a new tab do so inside GrayGuse; scripted pop-ups are blocked.",
    "http:// pages show a red <b>NOT SECURE</b> warning.",
    "Camera, microphone, location, notifications and pop-ups are always blocked. Only http and https pages open.",
    "Downloads go to GRAYGUSE PC › downloads and are never opened automatically.",
    "<b>KILL ALL CONNECTIONS (F3)</b> isolates the terminal. <b>CLOSE BROWSER</b> closes all tabs and wipes cookies, cache and logins.",
    "No history is kept. Session data lives in memory and is also wiped at sign-out and restart.")}
{note("warn", "WARNING.", "The browser is unsuitable for operational use. It is a convenience for administrative tasks only.")}
"""))

S.append(("s7-8", "7.8 Office", f"""
{img("m-office", "Office")}
{table(["Tool", "Use"], [
 ["Notes", "Text notes with [SEC=OFFICIAL] marking, saved in GRAYGUSE PC › office › notes."],
 ["Calculator", "Scientific calculator; save and name calculations."],
 ["Time", "Named stopwatches and countdowns. TO BANNER pins one to the status bar; RECORD stores split times. Timers keep running while you use other applications."],
 ["Calendar", "Five years back and forward; add entries per day."]])}
"""))

S.append(("s7-9", "7.9 SysFunc Admin", f"""
{img("m-sysfunc-system", "SysFunc Admin – System")}
{table(["Section", "Settings"], [
 ["System", "Volume, brightness, Night, mute, WLAN and Bluetooth radios, network isolation (F3) setup and ISOLATE PC, shut down / restart PC (with confirmation), EXIT GRAYGUSE. Items marked * are reserved for the Linux build."],
 ["Colour scheme", "Pick background and text/accent colours on the colour wheels. Contrast must be at least 7:1. Save named schemes; the preview shows both boxes. Only the white areas change – the primary task display and messages stay standard. Saved per user and restored at sign-in; the default returns at sign-out."],
 ["Units", "Metric or imperial."],
 ["F9–F11 keys", "Assign an action to each user key."],
 ["Users", "Admin only: create users (up to 3 more). New users receive their own key slot for shared contacts."],
 ["System info", "Version, operating system, processor, memory, uptime, storage, and the state of each hardware adapter (simulated adapters are labelled)."]])}
<div class="two">{img("b3-scheme", "Colour scheme editor")}{img("m-sysfunc-users", "User management (admin)")}</div>
"""))

S.append(("s7-10", "7.10 Medical Logs", f"""
{img("m-medical-locked", "Medical Logs – locked")}
<p>Medical Logs opens only with your <b>encryption key</b>, every time. It locks again when you leave the application, after 10 minutes idle and at sign-out. Each user sees only their own logs.</p>
{ul("<b>CASEVAC</b>: 9-line request (lines 1–9) plus mechanism, injuries, signs and treatment (MIST-AT).",
    "<b>Minor</b>: patient, date-time group, complaint, vitals, treatment, notes.",
    "Forms are a single column; the grey hints show what to enter. Logs from Beta 2 are converted automatically.",
    "<b>EXPORT PDF</b> creates an unencrypted PDF in medical › exports with [SEC=OFFICIAL - SENSITIVE MEDICAL DATA] on every page. Delete exports when no longer needed.",
    "<b>Med Info</b>: reference PDFs placed in medical › Med Info.")}
{note("warn", "WARNING.", "Medical Logs is not a certified medical-record system.")}
"""))

# ---------------------------------------------------------------- 8 Files
sec(8, "Your files and data", f"""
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
 ["GrayGuse runs in Task Manager but no window appears", "A hidden earlier copy holds the single-instance lock, or the graphics driver does not paint.", "End all GrayGuse tasks and start again. Use the <b>GrayGuse (safe graphics)</b> shortcut. Version 0.3.1 always shows the window within 8 s. Send the log to support."],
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
sec(9, "Troubleshooting", f"""
{table(["Symptom", "Likely cause", "Remedy"], tr, "trouble")}
<h3>Contacting support</h3>
<p>Before contacting support, note the S/N, the software version (SysFunc › System info) and what you did. Attach the day's log from <b>%LOCALAPPDATA%\\GrayGuse\\logs</b>. Logs contain no passwords or keys.</p>
<p>Web: <b>{WEB}</b> · Email: <b>{SUPPORT}</b></p>
""")

# ---------------------------------------------------------------- 10 Care
sec(10, "Care, updates and maintenance", f"""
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
sec(11, "Specifications", table(["Item", "Specification"], [
 ["Model", "GrayGuse F-TERMINAL 1515"], ["Software version", f"{VER} (Windows Beta 3)"], ["S/N · ARN · NSN", f"{SN} · {ARN} · {NSN}"],
 ["Platform", "Windows 10/11 x64 (beta); dedicated Linux field build (planned)"], ["Application runtime", "Electron 44 (Chromium), React 19"],
 ["Interface font", "Natural Mono (slashed zero)"], ["Display modes", "Normal, Night (red monochrome), Quiet (blank), user colour schemes ≥ 7:1 contrast"],
 ["Users", "1 admin + up to 3 users"], ["Encryption", "scrypt password hashing; AES-256-GCM data; per-user key slots"],
 ["Maps", "MapLibre GL, PMTiles; MGRS/UTM grid; WMM magnetic declination"], ["Imagery", "NSW Spatial Services: 4 m (z0–15), 0.25 m (z16–19) region; ~3.7 million tiles"],
 ["Radio (simulated)", "UHF CH1–80, VHF, HF; PTT WAIT 0.5 s, tail 0.3 s; Morse 700 Hz sidetone"],
 ["Phone link", "KDE Connect protocol v7, UDP 1716, TCP 1716–1764, mutual TLS"], ["Messaging", "Signal via signal-cli (≤ 5 chats)"],
 ["Browser", "≤ 10 tabs, in-memory session, DuckDuckGo Lite search"], ["Local AI", "llama.cpp llama-server, 127.0.0.1:18427; GGUF models from USB"],
 ["Tones", "Input, alert, error"]]))

# ---------------------------------------------------------------- 12 Legal
sec(12, "Legal information", f"""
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
<p>GrayGuse includes the following open-source components, used under their licences: Electron (MIT), React (MIT), Zustand (MIT), MapLibre GL JS (BSD-3-Clause), PMTiles (BSD-3-Clause), pdf.js (Apache-2.0), proj4js (MIT), mgrs (MIT), geomagnetism (Apache-2.0), node-qrcode (MIT), Inter typeface (SIL OFL 1.1), Natural Mono typeface © 2024 Vasily Draigo, derived from Noto Sans Mono © 2022 The Noto Project Authors (SIL OFL 1.1). Separately installed programs keep their own licences: llama.cpp (MIT), Qwen3 models (Apache-2.0), signal-cli (GPL-3.0), KDE Connect (GPL). GrayGuse implements the KDE Connect protocol for interoperability.</p>
<h3>Identifiers and addresses</h3>
<p class="small">The serial number, ARN, NSN, web address and support e-mail shown in this handbook are illustrative placeholders for the beta programme. They are not registered with any national codification bureau or government register and may not be active.</p>
""")

# ---------------------------------------------------------------- 13 Contributors
sec(13, "Contributors", f"""
<div class="contrib">
<div><b>Max Raguse</b><span>Founder, product owner and concept and interface designer. Defined the GrayGuse field-terminal concept, application suite, function-key scheme, visual identity and operational requirements; tested every beta on real hardware.</span></div>
<div><b>Claude</b> (AI model by Anthropic)<span>Software engineering: architecture, application code, encryption, phone-link and messaging integration, maps and imagery tooling, installer, automated tests, technical documentation and this handbook – working to the founder's specification and decisions.</span></div>
</div>
<h3>Acknowledgements</h3>
<p>NSW Spatial Services for open imagery; the OpenStreetMap, Protomaps, MapLibre, Electron, llama.cpp, KDE Connect and signal-cli communities; Vasily Draigo for Natural Mono; and everyone who reported issues during the beta.</p>
<h3>Document information</h3>
{table(["", ""], [["Title", "GrayGuse F-TERMINAL 1515 Owner's Handbook"], ["Applies to", f"Software {VER} (Windows Beta 3)"], ["Issue", ISSUE], ["Language", "English (Australian)"]], "narrow")}
""")

# ---------------------------------------------------------------- 14 Service record
sec(14, "Service record and notes", table(["Date", "Version installed / service performed", "By", "Initials"], [["", "", "", ""]] * 12, "record") + "<h3>Notes</h3>" + "<div class='lines'></div>")

# ================================================================ HTML
CSS = """
@page { size: A4; margin: 22mm 17mm 20mm 17mm; }
* { box-sizing: border-box; }
body { font-family: Arial, 'Liberation Sans', Helvetica, sans-serif; font-size: 10pt; line-height: 1.38; color: #111; margin: 0; }
h1 { font-size: 21pt; margin: 0 0 4mm; padding: 0 0 2mm; border-bottom: 1.4mm solid #e00000; break-after: avoid; letter-spacing: 0.02em; }
h2 { font-size: 14pt; margin: 6mm 0 2mm; padding: 1.2mm 2.5mm; background: #111; color: #fff; break-after: avoid; }
h3 { font-size: 11pt; margin: 4mm 0 1.5mm; color: #b00000; break-after: avoid; text-transform: uppercase; letter-spacing: 0.03em; }
p { margin: 0 0 2.2mm; }
.chapter { break-before: page; }
.sub { break-inside: auto; }
table { width: 100%; border-collapse: collapse; margin: 1.5mm 0 3.5mm; font-size: 8.8pt; }
th { background: #e00000; color: #fff; text-align: left; padding: 1.4mm 2mm; font-weight: 700; }
td { border-bottom: 0.25mm solid #bbb; padding: 1.3mm 2mm; vertical-align: top; }
tr { break-inside: avoid; }
tbody tr:nth-child(even) td { background: #f3f3f3; }
table.narrow { width: 75%; break-inside: avoid; }
table.narrow td:first-child { font-weight: 700; width: 38%; }
table.fkeys td:nth-child(2) { text-align: center; width: 13mm; }
table.fkeys td:first-child { font-weight: 700; width: 24mm; }
table.trouble td:first-child { font-weight: 700; width: 33%; }
table.record td { height: 9mm; }
figure { margin: 2mm 0 4mm; text-align: center; break-inside: avoid; }
figure img { border: 0.35mm solid #111; }
figcaption { font-size: 8pt; color: #555; margin-top: 1mm; font-style: italic; }
.two { display: flex; gap: 4mm; } .two figure { flex: 1; margin-top: 0; } .two img { width: 100% !important; }
.note { border-left: 2.2mm solid; padding: 2mm 3mm; margin: 2mm 0 3mm; font-size: 9.2pt; break-inside: avoid; }
.note.warn { border-color: #e00000; background: #fde8e8; } .note.warn b { color: #b00000; }
.note.caution { border-color: #f0a000; background: #fff5df; }
.note.info { border-color: #333; background: #eee; }
.sig { font-weight: 700; padding: 0.3mm 1.6mm; color: #fff; } .sig.warn { background: #e00000; } .sig.caution { background: #f0a000; color: #000; } .sig.info { background: #333; }
.kbd { display: inline-block; min-width: 9mm; padding: 0.4mm 1.4mm; border: 0.35mm solid #111; border-radius: 1mm; background: #111; color: #fff; font-weight: 700; text-align: center; font-size: 8.5pt; }
.kbd.red { background: #e00000; border-color: #e00000; }
ol.steps { padding-left: 6mm; margin: 1mm 0 3mm; } ol.steps li { margin-bottom: 1.2mm; }
ul { padding-left: 5mm; margin: 1mm 0 3mm; } ul li { margin-bottom: 1mm; }
pre { font-family: 'Liberation Mono', 'Courier New', monospace; font-size: 8.5pt; background: #111; color: #fff; padding: 3mm; }
.small { font-size: 8.3pt; color: #444; }
.toc { width: 100%; font-size: 10.5pt; } .toc td { border: 0; padding: 0.55mm 0; background: none !important; }
.toc td.pg { text-align: right; width: 14mm; font-weight: 700; } .toc tr.subrow td { font-size: 9.3pt; padding-left: 6mm; color: #333; }
.toc td.dots { border-bottom: 0.3mm dotted #888; }
.contrib div { border: 0.4mm solid #111; padding: 3mm 4mm; margin-bottom: 3mm; break-inside: avoid; }
.contrib b { font-size: 12pt; } .contrib span { display: block; margin-top: 1mm; }
.lines { height: 95mm; background: repeating-linear-gradient(#fff 0 8.6mm, #999 8.6mm 8.9mm); }
.plate { border: 0.8mm solid #111; padding: 4mm 5mm; margin-top: 4mm; width: 120mm; break-inside: avoid; }
.plate .row { display: flex; justify-content: space-between; border-bottom: 0.25mm solid #999; padding: 0.9mm 0; font-size: 10pt; }
.plate .row b { letter-spacing: 0.04em; }
.plate .head { background: #111; color: #fff; padding: 1.5mm 3mm; margin: -4mm -5mm 2mm; font-weight: 700; letter-spacing: 0.1em; }
"""

def body_html(pages=None):
    toc_rows = []
    for sid, title, _ in S:
        is_sub = sid.startswith("s7-")
        pg = (pages or {}).get(sid, "")
        toc_rows.append(f'<tr class="{"subrow" if is_sub else ""}"><td>{title}</td><td class="dots"></td><td class="pg">{pg}</td></tr>')
    toc = f"""<div class="front">
<h1>Contents</h1>
<table class="toc"><colgroup><col style="width:auto"><col style="width:25%"><col></colgroup>{''.join(toc_rows)}</table>
<div class="plate"><div class="head">IDENTIFICATION PLATE</div>
<div class="row"><span>MODEL</span><b>F-TERMINAL 1515</b></div>
<div class="row"><span>SOFTWARE</span><b>{VER}</b></div>
<div class="row"><span>S/N</span><b>{SN}</b></div>
<div class="row"><span>ARN</span><b>{ARN}</b></div>
<div class="row"><span>NSN</span><b>{NSN}</b></div>
<div class="row" style="border:0"><span>WEB</span><b>{WEB}</b></div></div>
</div>"""
    parts = []
    for sid, title, content in S:
        if sid.startswith("s7-"):
            parts.append(f'<section class="sub" id="{sid}"><h2>{title}</h2>{content}</section>')
        else:
            parts.append(f'<section class="chapter" id="{sid}"><h1>{title}</h1>{content}</section>')
    return f"<!doctype html><html><head><meta charset='utf-8'><style>{CSS}</style></head><body>{toc}{''.join(parts)}</body></html>"

COVER = f"""<!doctype html><html><head><meta charset='utf-8'><style>
@page {{ size: A4; margin: 0; }} body {{ margin:0; font-family: Arial, 'Liberation Sans', sans-serif; }}
.c {{ width:210mm; height:296mm; background:#000; color:#fff; position:relative; overflow:hidden; }}
.bar {{ position:absolute; left:0; right:0; top:0; height:9mm; background:#e00000; }}
.logo {{ position:absolute; left:18mm; top:52mm; width:174mm; }}
.t1 {{ position:absolute; left:18mm; top:122mm; font-size:34pt; font-weight:700; letter-spacing:0.06em; }}
.t2 {{ position:absolute; left:18mm; top:138mm; font-size:14pt; color:#ccc; letter-spacing:0.04em; }}
.chev {{ position:absolute; right:-40mm; top:150mm; width:170mm; opacity:0.16; }}
.rule {{ position:absolute; left:18mm; width:60mm; top:156mm; height:1.6mm; background:#e00000; }}
.id {{ position:absolute; left:18mm; bottom:34mm; font-size:10pt; line-height:1.7; color:#ddd; }}
.id b {{ color:#fff; display:inline-block; width:22mm; }}
.foot {{ position:absolute; left:18mm; right:18mm; bottom:14mm; font-size:9pt; color:#aaa; display:flex; justify-content:space-between; border-top:0.3mm solid #444; padding-top:3mm; }}
.lang {{ position:absolute; right:18mm; bottom:34mm; text-align:right; font-size:10pt; color:#ddd; line-height:1.7; }}
</style></head><body><div class="c"><div class="bar"></div>
<img class="logo" src="img/grayguse-logo-white-transparent.png">
<div class="t1">OWNER'S HANDBOOK</div>
<div class="t2">Operation · Troubleshooting · General instructions</div>
<div class="rule"></div>
<svg class="chev" viewBox="0 0 140 200"><polygon fill="#e00000" points="0,0 52,0 112,100 52,200 0,200 60,100"/></svg>
<div class="id"><b>S/N</b>{SN}<br><b>ARN</b>{ARN}<br><b>NSN</b>{NSN}<br><b>VERSION</b>{VER} · Windows Beta 3</div>
<div class="lang">English (AU)<br>{ISSUE}</div>
<div class="foot"><span>{WEB}</span><span>Read all safety notices before use · Keep with the terminal</span></div>
</div></body></html>"""

BACK = f"""<!doctype html><html><head><meta charset='utf-8'><style>
@page {{ size: A4; margin: 0; }} body {{ margin:0; font-family: Arial, 'Liberation Sans', sans-serif; }}
.c {{ width:210mm; height:296mm; background:#000; color:#fff; position:relative; }}
.bar {{ position:absolute; left:0; right:0; bottom:0; height:9mm; background:#e00000; }}
.icon {{ position:absolute; left:80mm; top:80mm; width:50mm; }}
.logo {{ position:absolute; left:45mm; top:150mm; width:120mm; }}
.txt {{ position:absolute; left:18mm; right:18mm; bottom:28mm; text-align:center; font-size:9.5pt; color:#bbb; line-height:1.7; }}
.txt b {{ color:#fff; }}
</style></head><body><div class="c">
<img class="icon" src="img/grayguse-icon-256.png"><img class="logo" src="img/grayguse-logo-white-transparent.png">
<div class="txt"><b>GrayGuse F-Devices</b><br>{WEB} · {SUPPORT}<br>Model F-TERMINAL 1515 · S/N {SN} · {ARN} · NSN {NSN}<br>© 2026 GrayGuse F-Devices. Specifications subject to change without notice. {ISSUE}.</div>
<div class="bar"></div></div></body></html>"""

HEADER = """<div style="font-family:Arial,'Liberation Sans',sans-serif;font-size:7.5pt;width:100%;margin:0 17mm;display:flex;justify-content:space-between;color:#444;border-bottom:0.3mm solid #e00000;padding-bottom:1.5mm">
<span><b style="color:#000">GRAYGUSE</b> F-TERMINAL 1515 · OWNER'S HANDBOOK</span><span>S/N """ + SN + """</span></div>"""
FOOTER = """<div style="font-family:Arial,'Liberation Sans',sans-serif;font-size:7.5pt;width:100%;margin:0 17mm;display:flex;justify-content:space-between;color:#444">
<span>""" + ISSUE + " · v" + VER + """</span><span><b style="color:#000"><span class="pageNumber"></span></b></span><span>""" + WEB + """</span></div>"""

if __name__ == "__main__":
    pages = json.load(open(sys.argv[1])) if len(sys.argv) > 1 and os.path.exists(sys.argv[1]) else None
    open(os.path.join(HB, "body.html"), "w").write(body_html(pages))
    open(os.path.join(HB, "cover.html"), "w").write(COVER)
    open(os.path.join(HB, "back.html"), "w").write(BACK)
    json.dump({"header": HEADER, "footer": FOOTER, "titles": {sid: t for sid, t, _ in S}}, open(os.path.join(HB, "meta.json"), "w"))
