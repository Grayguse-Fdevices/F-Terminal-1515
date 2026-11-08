#!/usr/bin/env python3
"""GrayGuse F-TERMINAL 1515 – Administration and Technician's Manual (26.1.1, Milestone 2). Marked OFFICIAL: SECRET."""
from hb_common import *
from m2_common import MILESTONE, REGULATORY, drones_table, logos_html, parts_table, radios_table, ranges_table

VER = "26.1.1"
ISSUE = "Issue 2 · 08 NOV 2026"
MARK = "OFFICIAL: SECRET"

def voucher(n):
    rows = [["", "", "", "", "", "", "", "", "", ""] for _ in range(7)]
    chk = ('<td class="chk">AI USB (G:) ☐ S ☐ NS<br>Camera SD (D:) ☐ S ☐ NS<br>Maps SSD (F:) ☐ S ☐ NS<br>Update USB ☐ S ☐ NS<br>RTL-SDR ☐ S ☐ NS<br>GNSS ☐ S ☐ NS · AIOC ☐ S ☐ NS<br>Router ☐ S ☐ NS · Power bank ☐ S ☐ NS</td>')
    head = ["Date/time out", "NSN / S/N", "Issued to (no., name, unit)", "Removables and peripherals (S = supplied, NS = not supplied)", "Purpose / task", "Signature (borrower)", "Issued by (technician / store)", "Due back", "Returned (date/time) · condition", "Received by (signature)"]
    body = "".join("<tr>" + "".join(("" if i != 3 else chk) if i == 3 else "<td></td>" for i in range(10)) + "</tr>" for _ in rows)
    return f"""<h1>Equipment Issue and Return Voucher – sheet {n} of 4</h1>
<p class="small">Complete one line each time the F-TERMINAL 1515 or its peripherals leave or return to the store. Check the Disk Passphrase holder is recorded separately (section 4). Tick every removable drive and peripheral as Supplied (S) or Not supplied (NS). Report missing items at once.</p>
<table class="voucher"><thead><tr>{"".join(f"<th>{h}</th>" for h in head)}</tr></thead><tbody>{body}</tbody></table>
<p class="small">Condition codes: S serviceable · U unserviceable · D damaged · M missing items (list overleaf). Store this sheet as {MARK}.</p>"""

M = Manual(
    name="admin", cover_title="ADMINISTRATION AND TECHNICIAN'S MANUAL", cover_sub="Installation · Maintenance · Updates · Requests and signing",
    header_title="F-TERMINAL 1515 · ADMINISTRATION AND TECHNICIAN'S MANUAL", version=VER, issue=ISSUE,
    plate=[("MODEL", "F-TERMINAL 1515"), ("SOFTWARE", f"GrayGuse {VER}"), ("HARDWARE", "Dell Chromebook 3110 2-in-1 (P30T002)"), ("S/N", SN), ("NSN", NSN), ("CLASSIFICATION", MARK)],
    cover_ids=[("S/N", SN), ("NSN", NSN), ("VERSION", f"GrayGuse {VER} – {MILESTONE}"), ("COPY No.", "______")],
    back_line=f"{MARK} · Model F-TERMINAL 1515 · S/N {SN}",
    filename="GrayGuse-F-TERMINAL-1515-Administration-and-Technicians-Manual.pdf",
    marking=MARK, style="bare", pre=[voucher(i) for i in range(1, 5)],
)

def cmd(*lines):
    return "<pre>" + "\n".join(lines) + "</pre>"

# ---------------------------------------------------------------- 1 Handling
M.sec(1, "Handling and security of this manual", f"""
{note("warn", "WARNING – " + MARK + ".", "This manual describes how the terminal's protection works, how to open the maintenance console and how updates are signed. Issue it only to authorised administrators and technicians. Keep it locked away when not in use. Do not copy it. Report a lost copy immediately.")}
{table(["Secret / item", "Held by", "Never"], [
 ["<b>Disk Passphrase</b>", "Authorised holders named by the administrator (normally the administrator and one technician).", "Written on or stored with the terminal; sent by message or e-mail."],
 ["Maintenance account password (<b>ggtech</b>)", "Technicians.", "Given to operators."],
 ["GrayGuse administrator (User 1) password and encryption key", "The administrator.", "Shown or stored in plain text anywhere."],
 ["<b>Update signing key</b> (private key file + signing passphrase)", "The administrator's PC only (%USERPROFILE%\\GrayGuse-Signing).", "Copied to a terminal, a USB update drive, e-mail or cloud storage."],
 ["Stock Chromebook firmware backup", "Technician, stored securely per terminal.", "Discarded – it is the only way back to ChromeOS."]])}
<h3>Roles</h3>
{table(["Role", "Does"], [
 ["Operator (User 2–5)", "Uses the terminal (Owner's Handbook)."],
 ["Administrator (User 1)", "Creates users, pairs phones, approves and signs requests and updates, applies updates in SysFunc › Maintenance, holds the Disk Passphrase."],
 ["Technician", "Installs and reinstalls terminals, uses the maintenance console, installs map packs, AI media and tools, makes backups, fixes faults."]])}
""")

# ---------------------------------------------------------------- 2 Version history
hist = [
 ["0.1.0 – Milestone 1", "Oct 2026", "Windows", "Shell: sign-in with scrypt-hashed passwords, status bar (local + ZULU time, battery, signal levels), application launcher, function keys F1 Quiet, F2 Night, F3 coms disconnect, F12 sign-out/zeroise screen; Night mode at start; three-attempt sign-in limit."],
 ["0.2.0 – Beta 2", "Oct 2026", "Windows", "Natural Mono interface; Coms (UHF/VHF/HF, PTT wait/tail, Morse), Office (notes, scientific calculator, timers on the banner, calendar), Lookup (local files, articles, local AI from USB), Medical Logs (encrypted CASEVAC/minor, PDF export), Image Analyse (import, edit, RAW preview), Maps Offline + weather, UAV placeholder; GRAYGUSE PC folder; installer; NSW imagery downloader."],
 ["0.3.0 – Beta 3", "Nov 2026", "Windows", "Primary task display; countdown ACK alerts; F12 3 s siren; red Medical launcher; units; colour schemes (7:1 contrast); user management (admin + 3); shared encrypted contacts with per-user key slots; WLAN/Ethernet/Bluetooth pages; Cellular phone link (KDE Connect protocol) with dialler and SMS; Signal via signal-cli; F3 full network isolation with exact restore; Maps GR/lat-long grid with rulers, compass, tap-to-POI, route stops and leg speeds, imperial units, NSW imagery + hybrid, map pack manager; image annotations and edit-first import queue; single-column medical forms; private Internet Browser."],
 ["0.3.1 – Beta 3.1", "Nov 2026", "Windows", "Window always appears (fallback show, startup errors displayed), start-up diagnostics, safe-graphics mode."],
 ["0.4.0 – Beta 4", "Nov 2026", "Windows + Android", "Imagery downloader runs alongside GrayGuse; grey grid with slanted ruler labels; Australia-wide place/GR/lat-long search; MSG notices for cellular/Signal messages and calls; message tone; battery warnings 25/15/10 % and sleep at 5 %; browser disclaimer; UAV Cockpit flies DJI aircraft through the GrayGuse Lite bridge (WASD/arrows/Q/E/G/R/T, pinned TLS link, hover on silence); USB radio interface (Digirig) with built-in whisper.cpp transcription; companion link (QR pairing, FT1515 overview, Lite sign-in and encrypted medical sync); Android apps GrayGuse Terminal Lite and FT1515; MapLibre 6.14 security update; handbooks."],
 ["1.1.0-beta.5 – Beta 5", "Nov 2026", "Windows", "Function keys F1–F10: F9 the only user key, F10 sign out / hold 3 s zeroise, F11 and F12 no longer used; up to 5 users including the administrator; AIOC radio cable with DTR PTT (Digirig stays on RTS); zeroise on Windows remains sign-out only. Same code base as 1.1.0."],
 ["1.1.0", "08 NOV 2026", "Linux terminal + Android", "GrayGuse runs as the terminal's own system: Debian 13 with full-disk encryption, starts straight into GrayGuse (autologin + cage kiosk); <b>Disk Passphrase</b> at power-on; <b>real zeroise</b> (LUKS keys destroyed, power off; Disk Passphrase required from the sign-in screen); Linux control of WLAN/Ethernet (NetworkManager), Bluetooth (BlueZ), volume (PipeWire), brightness, radios (rfkill); F3 through the root helper; USB/SD automount with EJECT; Chromebook top row = F1–F10 (keyd); USB GPS receiver with position on the map; AIOC radio; built-in English speech model; AI runtime runs from a FAT/exFAT USB stick; firewall; SysFunc › Maintenance (Terminal ID, signed USB updates, per-user time zones, maintenance console); signing tools for the administrator's PC; Android apps 1.1.0 (F10 zeroise label, release-signed)."],
]
hist += [
 ["Imagery Downloader (standalone)", "08 NOV 2026", "Windows", "<b>Retired</b> – downloading NSW imagery, street map and terrain is built into GrayGuse (Maps › Map packs, administrator). BUILD-MAP-PACK script also retired."],
 ["FT1515 (Android)", "08 NOV 2026", "Android", "<b>Retired</b> – its live terminal overview is part of GrayGuse Terminal Lite 26.1.1."],
 ["26.1.1-beta.6 – Windows Test Environment", "08 NOV 2026", "Windows", "Same code as 26.1.1, labelled Windows Test Environment – not for field operations. Map installer and imagery download run inside GrayGuse; GNSS receiver read from its COM port; drive assignment page shown with inert buttons; zeroise remains sign-out only."],
 ["<b>26.1.1 – Milestone 2 (Field Tested)</b>", "08 NOV 2026", "<b>Linux terminal</b> + Android", "SatSystem operational: GNSS sky plot, constellations, C/N0, fix and DOP from the u-blox receiver; optional RTL-SDR – aircraft (ADS-B), ships (AIS), Meteor-M weather-satellite pictures with pass prediction; first-start <b>drive assignment</b> (G: AI MODEL, D: IMAGE ANALYSE, F: MAPS); <b>built-in map installer</b> (administrator) writing to the F: MAPS drive; maps read from GRAYGUSE-MAPS on any drive; live GPS position on the map; GrayGuse Terminal Lite 26.1.1 with the terminal overview (signed-in users, connected phones); peripherals list and reorder parts; manuals reissued."],
]
M.sec(2, "Version history", f"""
<p>Every version of GrayGuse, newest last. Keep this page with the service record so you know what each terminal runs (SysFunc › System info shows the installed version).</p>
{table(["Version", "Date", "Platform", "Changes"], hist)}
<h3>Versions after 26.1.1</h3>
{table(["Version", "Date", "Platform", "Changes / request references"], [["", "", "", ""]] * 6, "record")}
""")

# ---------------------------------------------------------------- 3 Installing
M.sec(3, "Installing a terminal", f"""
<p>Installation turns a Dell Chromebook 3110 2-in-1 (label: Reg Model P30T, type P30T002) into an F-TERMINAL 1515. It takes about two hours. The same procedure is used to <b>reinstall after a zeroise</b> – then skip 3.2, the firmware is already done.</p>
<h3>You need</h3>
{ul("The Chromebook and its USB-C charger; a small Phillips screwdriver and a plastic pry tool.",
    "A PC with internet, and two USB sticks (8 GB or more): one for the Debian installer, one for the GrayGuse install folder.",
    "<b>GRAYGUSE-1.1-INSTALL</b> (unzipped onto the second stick) with your <b>update-key.pem</b> copied into it (section 6.1).",
    "Wi-Fi with internet for the terminal during installation.",
    "The new Disk Passphrase and maintenance-account password, decided beforehand.")}
""")

M.sub("s3-2", "3.2 Firmware – MrChromebox UEFI (Full ROM)", f"""
{note("warn", "WARNING.", "Replacing the firmware removes ChromeOS for good unless the stock firmware backup is kept. Follow every step; do not interrupt the flashing step or remove power during it.")}
<h3>a) Remove the firmware write protection (battery method)</h3>
{steps("Shut the Chromebook down and unplug the charger.",
       "Remove the screws on the bottom cover and lift the cover off with the pry tool, starting at the hinge side.",
       "Disconnect the battery cable from the mainboard (pull the connector straight out by its edges). Leave the cover loose.",
       "From now until step 3.2 c) is finished, run the Chromebook <b>on the USB-C charger only</b>.")}
<h3>b) Developer mode</h3>
{steps("With the charger connected, hold <b>Esc + Refresh (⟳)</b> and press <b>Power</b>. The recovery screen appears.",
       "Press <b>Ctrl + D</b> and confirm turning OS verification off. The Chromebook erases itself and restarts (5–10 minutes).",
       "At the <i>OS verification is off</i> screen press <b>Ctrl + D</b>.",
       "At the ChromeOS welcome screen connect to Wi-Fi. Do not sign in.",
       "Press <b>Ctrl + Alt + → </b> (the forward key, second from the left on the top row) for the console. Log in as <b>chronos</b> (no password).")}
<h3>c) Flash the UEFI firmware</h3>
{cmd("cd; curl -LOf https://mrchromebox.tech/firmware-util.sh", "sudo bash firmware-util.sh")}
{steps("Check the header: the device must read <b>Dell Chromebook 3110 / 3110 2-in-1</b> (board <b>DEDEDE</b>, model CRET/CRET360) and <b>Fw WP: Disabled</b>. If WP shows Enabled, the battery is still connected – stop and repeat a).",
       "If the menu does not offer <b>Install/Update UEFI (Full ROM) Firmware</b> for this device, <b>stop</b>: this terminal cannot be used.",
       "Choose <b>Install/Update UEFI (Full ROM) Firmware</b> and accept.",
       "When asked, insert a USB stick and save the <b>stock firmware backup</b>. Label it with the terminal's S/N and store it securely.",
       "When the script reports success, choose <b>Power off</b>.",
       "Reconnect the battery cable, refit the bottom cover and its screws.")}
<p>On power-on the terminal now shows the coreboot/MrChromebox logo instead of the ChromeOS warning screen. <b>Esc</b> during that logo opens the boot menu.</p>
""")

M.sub("s3-3", "3.3 Debian 13 with disk encryption", f"""
<h3>Make the installer stick (on the PC)</h3>
{steps("Download <b>debian-13.x.x-amd64-netinst.iso</b> and <b>SHA256SUMS</b> from www.debian.org/distrib and check the checksum.",
       "Write the ISO to the first stick with Rufus (choose DD image mode) or balenaEtcher.")}
<h3>Install</h3>
{steps("Insert the stick, power on, press <b>Esc</b> at the logo, choose the USB stick, then <b>Install</b> (the text installer).",
       "Language <b>English</b>; location <b>other › Oceania › Australia</b>; locale <b>en_AU.UTF-8</b>; keyboard <b>American English</b>.",
       "Network: choose the Wi-Fi adapter and connect.",
       "Hostname: <b>ft1515-</b> plus the last four characters of the S/N. Domain: leave empty.",
       "Root password: <b>leave empty</b> (the next account gets administrator rights through sudo).",
       "Full name <b>GrayGuse Technician</b>, username <b>ggtech</b>, the maintenance-account password (twice).",
       "Time zone: <b>New South Wales</b>.",
       "Partitioning: <b>Guided – use entire disk and set up encrypted LVM</b>. Choose the internal disk (<b>mmcblk0</b>, 32 or 64 GB) – never the USB stick. <b>All files in one partition</b>. Confirm writing the changes.",
       "Let the installer overwrite the disk with random data (takes a while; it is part of the protection).",
       "Enter the <b>Disk Passphrase</b> twice. Accept the maximum size for the volume group and write the changes.",
       "Software selection: <b>untick</b> “Debian desktop environment” and “GNOME”; tick <b>only “standard system utilities”</b>. Do not install an SSH server.",
       "Finish; remove the stick when asked. The terminal restarts and asks for the Disk Passphrase; then log in as <b>ggtech</b>.")}
{note("caution", "CAUTION.", "Do not choose a desktop. GrayGuse provides the whole screen; a desktop would start instead of GrayGuse.")}
""")

M.sub("s3-4", "3.4 GrayGuse", f"""
{steps("Insert the GrayGuse stick and copy the install folder to the home folder:",
       "Run the setup (needs internet; about 15 minutes). It checks the system, installs the packages and GrayGuse, sets up the kiosk start, keys, root helper, firewall, time zone and quiet boot, and installs your update key:",
       "Set up the Chromebook speakers and microphones (without sudo; answer its questions):",
       "Restart:")}
{cmd("lsblk                                   # the stick is e.g. sda1",
     "sudo mount /dev/sda1 /mnt",
     "cp -r /mnt/GRAYGUSE-1.1-INSTALL ~/ && sudo umount /mnt",
     "cd ~/GRAYGUSE-1.1-INSTALL",
     "sudo bash setup-grayguse.sh",
     "bash setup-audio.sh",
     "sudo systemctl reboot")}
<p>The setup also installs <code>rtl-sdr</code> and <code>dump1090-mutability</code> (SatSystem aircraft) where Debian provides them; the dump1090 background service is disabled – GrayGuse starts it only when SatSystem asks.</p>
<p>The setup script ends with <b>DONE</b>, the Terminal ID (e.g. <b>FT1515-3A9C1F</b>) and the installed version. Write the Terminal ID into the install record (section 13). If it stops, it says why – fix the cause and run it again; it is safe to repeat.</p>
<h3>First start</h3>
{steps("Power on → Disk Passphrase → GrayGuse starts in Night mode.",
       "The administrator creates <b>User 1</b> (Owner's Handbook 3).",
       "<b>Drive assignment – first start:</b> insert the AI USB, the camera SD card and the maps SSD; assign G: AI MODEL, D: IMAGE ANALYSE and F: MAPS; FINISH. This page does not return until the next installation.",
       "Set up shared contacts when asked.",
       "Coms › WLAN: connect to the Wi-Fi again (the installer's Wi-Fi setting is replaced by GrayGuse's network control).",
       "SysFunc › Maintenance: check the Terminal ID and <b>Update key: INSTALLED</b>.")}
<h3>Acceptance checks</h3>
{table(["✓", "Check"], [
 ["☐", "Every top-row key does F1–F10 (F1 Quiet on/off, F2 Night, F3 isolate/restore, F10 sign-out dialog – ESC)."],
 ["☐", "Hold F10 3 s: zeroise dialog appears – press <b>ESC</b>. <b>Never confirm on a terminal in service.</b>"],
 ["☐", "Touchscreen and touchpad; volume and brightness in SysFunc."],
 ["☐", "Speakers, headset and microphone (Coms radio monitor; Office tone)."],
 ["☐", "WLAN, Bluetooth scan, Ethernet through the hub."],
 ["☐", "USB stick appears and EJECT works; drives show as G:/D:/F:; GNSS fix in SatSystem and Maps; AIOC radio check."],
 ["☐", "SatSystem aircraft tab with the RTL-SDR (if issued)."],
 ["☐", "Phones paired (SysFunc › Companion devices)."],
 ["☐", "Lid close → sleep, open → same screen; SHUT DOWN PC."]], "narrow")}
""")

# ---------------------------------------------------------------- 4 Disk Passphrase
M.sec(4, "The Disk Passphrase", f"""
<p>The Disk Passphrase unlocks the encrypted system disk at every power-on, and authorises <b>zeroise from the sign-in screen</b>. It is not a GrayGuse password: GrayGuse users, passwords and encryption keys are separate.</p>
<h3>Choosing it</h3>
{ul("At least five random words or 20 characters; not used anywhere else.",
    "Typed on the terminal's US keyboard layout – avoid characters that are hard to find under stress.",
    "Known to as few people as possible (section 1).")}
<h3>Changing it or adding a second one (maintenance console)</h3>
<p>The disk has several key slots; any valid passphrase unlocks it and authorises zeroise. Find the encrypted partition first (normally <b>/dev/mmcblk0p3</b>):</p>
{cmd("lsblk -f | grep crypto_LUKS",
     "sudo cryptsetup luksChangeKey /dev/mmcblk0p3     # change: old, then new twice",
     "sudo cryptsetup luksAddKey /dev/mmcblk0p3        # add a second passphrase (e.g. technician)",
     "sudo cryptsetup luksRemoveKey /dev/mmcblk0p3     # remove one (type the one to remove)")}
{note("warn", "WARNING – NO HEADER BACKUPS.", "Never make a LUKS header backup (cryptsetup luksHeaderBackup) or a disk image of the terminal. A copy of the header would let someone read a zeroised terminal's disk again.")}
{note("caution", "CAUTION.", "If every Disk Passphrase is forgotten the terminal cannot start. It must be reinstalled (section 3) and the data is lost – this is intended.")}
""")

# ---------------------------------------------------------------- 5 Accounts and console
M.sec(5, "Accounts, access and the maintenance console", f"""
{table(["Account", "Purpose", "Sign-in"], [
 ["<b>grayguse</b> (system)", "Runs GrayGuse full screen on the first console.", "Automatic; has no password and cannot log in otherwise. May run only the GrayGuse root helper as root."],
 ["<b>ggtech</b> (system)", "Maintenance account with sudo.", "Maintenance console (second console) only. No remote access is installed."],
 ["GrayGuse User 1", "Administrator inside GrayGuse.", "GrayGuse sign-in."],
 ["GrayGuse Users 2–5", "Operators.", "GrayGuse sign-in."]])}
<h3>Opening the maintenance console</h3>
{steps("Sign in to GrayGuse as the administrator. SysFunc Admin › <b>Maintenance</b>.",
       "Under <b>Maintenance console</b> enter the administrator username and password again and press <b>MAINTENANCE CONSOLE</b>.",
       "The screen switches to a text console. Log in as <b>ggtech</b>. GrayGuse keeps running in the background.",
       "When finished: <b>exit</b>, then <b>Ctrl + Alt + F1</b> (Ctrl + Alt + the back key) returns to GrayGuse.")}
{img("m-sysfunc-maint", "SysFunc › Maintenance (shown on a test unit; a terminal shows its Terminal ID)")}
<p class="small">Ctrl + Alt + F2 also reaches the console login directly; the ggtech password still protects it.</p>
<h3>Useful commands</h3>
{table(["Task", "Command"], [
 ["Restart GrayGuse only", "<code>sudo systemctl restart getty@tty1</code>"],
 ["GrayGuse logs", "<code>sudo ls /home/grayguse/.config/GrayGuse/logs/</code> then <code>sudo less …/grayguse-YYYY-MM-DD.log</code>"],
 ["Root helper log (zeroise checks, isolation, updates)", "<code>journalctl -t gg-root</code>"],
 ["Kiosk start problems", "<code>journalctl -b -u getty@tty1</code>"],
 ["Network", "<code>nmcli device</code> · <code>nmcli device wifi list</code> · <code>nmcli connection</code>"],
 ["Key test (top row)", "<code>sudo keyd monitor</code> (Ctrl + C to end)"],
 ["Time and time zone", "<code>timedatectl</code>"],
 ["USB serial devices (AIOC, GPS)", "<code>ls -l /dev/serial/by-id/</code>"],
 ["Disk space", "<code>df -h /</code>"],
 ["Security updates for the system (internet needed)", "<code>sudo apt update &amp;&amp; sudo apt full-upgrade</code> then <code>sudo systemctl reboot</code>"],
 ["Terminal ID and update key", "<code>cat /etc/grayguse/terminal.json</code> · <code>ls -l /etc/grayguse/update-key.pem</code>"]], "trouble")}
<h3>Installing content for the operators</h3>
<p>USB drives inserted while GrayGuse runs appear under <code>/media/grayguse/&lt;LABEL&gt;</code>. Copy into GRAYGUSE PC and give the files to the kiosk account:</p>
{cmd('G="/home/grayguse/GRAYGUSE PC"',
     'sudo cp -r /media/grayguse/USB/maps/*.pmtiles "$G/NAV/maps/"',
     'sudo cp -r /media/grayguse/USB/procedures/* "$G/procedures/"',
     'sudo chown -R grayguse:grayguse "$G"')}
{table(["Content", "How"], [
 ["Street map, terrain, NSW imagery", "Administrator: Maps › Map packs › map installer, saved to the F: MAPS drive (online, hours). Or prepare the same SSD on a Windows PC with the GrayGuse Windows Test Environment (same Maps › Map packs) and plug it in – maps are read from GRAYGUSE-MAPS on any drive."],
 ["SDR decoders (optional RTL-SDR)", "Aircraft: dump1090-mutability is installed by the setup. Ships: AIS-catcher, weather satellites: SatDump – install their Debian 13 packages from the Peripheral Software download list (<code>sudo apt install ./file.deb</code>) or put the programs in <code>GRAYGUSE PC/tools/sdr/</code>. SatSystem names any missing decoder."],
 ["AI USB stick", "exFAT stick (assigned <b>G:</b>) with <code>GRAYGUSE_AI/runtime/</code> = all files of a llama.cpp Linux x64 release (llama-server and its libraries) and <code>GRAYGUSE_AI/models/</code> = the GGUF model the technician chooses for the task (memory: 4 GB terminals ≈ 2 GB models, 8 GB ≈ 5 GB). It runs from the stick; nothing is copied to the terminal."],
 ["Signal", "Download the <b>Linux native</b> signal-cli release; put the <code>signal-cli</code> program at <code>GRAYGUSE PC/tools/signal-cli/bin/signal-cli</code> and make it executable (<code>sudo chmod 755</code>)."],
 ["Larger speech model (optional)", "Copy a whisper.cpp model (e.g. ggml-base.en.bin) into <code>GRAYGUSE PC/tools/whisper/</code>. More accurate, about 2.5 × slower on this processor."]])}
<h3>Backups</h3>
<p>Back up to a USB drive that is itself protected and handled as classified material:</p>
{cmd('sudo tar -C /home/grayguse -czf /media/grayguse/BACKUP/ft1515-$(date +%F).tgz "GRAYGUSE PC" .config/GrayGuse')}
<p>Restore onto a reinstalled terminal (before the first GrayGuse start, from the console):</p>
{cmd('sudo tar -C /home/grayguse -xzf /media/…/ft1515-YYYY-MM-DD.tgz && sudo chown -R grayguse:grayguse /home/grayguse')}
<p class="small">Medical logs and contacts stay encrypted with the users' keys inside the backup; notes, routes and photos do not – protect the drive.</p>
""")

# ---------------------------------------------------------------- 6 Updates
M.sec(6, "Signed updates", f"""
<p>The terminal accepts changes only from a USB drive carrying a <b>GRAYGUSE-UPDATE</b> folder signed with the administrator's <b>update signing key</b>. A signed update can carry a new GrayGuse version, per-user settings (time zone), or both. The terminal checks the signature twice (in GrayGuse and again in the root helper) and refuses anything unsigned, altered, meant for another terminal, already applied, or older than what is installed.</p>
""")
M.sub("s6-1", "6.1 The update signing key (once)", f"""
{steps("On the administrator's Windows PC install <b>Git for Windows</b> (it includes OpenSSL 3).",
       "Unzip <b>GrayGuse-Signing-Tools</b> and run <b>MAKE-SIGNING-KEY.cmd</b>.",
       "Choose a <b>signing passphrase</b> (asked twice). It protects the private key file.",
       "The tool shows the <b>key fingerprint</b> and opens %USERPROFILE%\\GrayGuse-Signing: <b>update-signing-key.PRIVATE.pem</b> stays there; <b>update-key.pem</b> is the public key.",
       "Copy <b>update-key.pem</b> (public only) into GRAYGUSE-1.1-INSTALL before installing a terminal. Write the fingerprint in the key register (8.1).",
       "Back up the private key file to an encrypted offline drive kept with this manual.")}
<p>To install or replace the public key on a terminal that is already in service (maintenance console):</p>
{cmd("sudo install -o root -g root -m 0644 /media/grayguse/USB/update-key.pem /etc/grayguse/update-key.pem")}
{note("warn", "WARNING.", "If the private key or its passphrase may be compromised: make a new key, install the new update-key.pem on every terminal, and mark the old key retired in 8.1. The setup script refuses a private key placed in the install folder by mistake.")}
""")
M.sub("s6-2", "6.2 Making an update", f"""
{steps("Insert a USB drive (FAT32 or exFAT) into the administrator's PC.",
       "Run <b>NEW-UPDATE.cmd</b> and answer: drive; request reference (e.g. <b>REQ-2026-0001</b>, used once only); Terminal ID or <b>ANY</b>; one-line description; the new <b>grayguse_X.Y.Z_amd64.deb</b> (or Enter for none); user numbers and time zones (or Enter for none).",
       "Enter the signing passphrase. The tool signs update.json, checks the signature, and prints the <b>key fingerprint</b> and <b>signature check</b> value.",
       "Write the line into the request and signing record (8.2). The tool also keeps signing-record.csv beside the key.")}
<p>The drive now holds:</p>
{cmd("GRAYGUSE-UPDATE\\update.json            what to change (readable text)",
     "GRAYGUSE-UPDATE\\update.json.sig        Ed25519 signature",
     "GRAYGUSE-UPDATE\\grayguse_X.Y.Z_amd64.deb   (only with a new version)")}
""")
M.sub("s6-3", "6.3 Applying an update on the terminal", f"""
{steps("Sign in as the administrator. Insert the update drive into the hub.",
       "SysFunc Admin › Maintenance › <b>SEARCH USB DRIVES</b>. The update is listed with its reference, <b>SIGNED ✓</b>, the version and/or user time zones, and <b>READY</b>.",
       "Press <b>APPLY</b> (settings only) or <b>INSTALL</b> (new version) and confirm.",
       "Settings apply at once (a user's time zone at their next sign-in). A new version installs and the terminal <b>restarts</b>; the Disk Passphrase is needed again.",
       "Check SysFunc › System info (version) or Maintenance (user time zones, applied requests). Initial the record (8.2).")}
{table(["Message", "Meaning"], [
 ["NOT SIGNED (update.json.sig MISSING)", "The folder was copied incompletely or made without the tool."],
 ["BAD SIGNATURE", "Signed with another key, or update.json was changed after signing. Make it again."],
 ["NO KEY ON TERMINAL", "/etc/grayguse/update-key.pem missing – install it (6.1)."],
 ["FOR TERMINAL … , THIS IS …", "Made for another Terminal ID."],
 ["… WAS ALREADY APPLIED", "Each request reference is accepted once. Use a new reference."],
 ["OLDER VERSION – DOWNGRADE REFUSED", "The package is older than the installed version."],
 ["PACKAGE FILE MISSING OR DAMAGED (SHA-256)", "Copy the .deb again; do not rename it."],
 ["INSTALL FAILED", "See <code>journalctl -t gg-root</code> in the maintenance console."]], "trouble")}
<p class="small">Windows Beta 5 is not updated this way; it is replaced with its installer.</p>
""")

# ---------------------------------------------------------------- 7 Requests
M.sec(7, "Requests from users (time zone, language)", f"""
<p>Users do not change system settings themselves. A user who needs a different time zone or language asks the administrator or technician, who handles it as a signed request:</p>
{steps("Record the request in 8.2: date, reference, the user's <b>number</b> (never the username), what was asked.",
       "Approve it (or refuse and note why).",
       "Make the signed update (6.2) – time zone per user number.",
       "Apply it (6.3). The user's clock changes at their next sign-in; signing out returns the terminal to the standard time zone (Australia/Sydney).",
       "Complete the record and tell the user.")}
<h3>Time zones</h3>
{table(["Area", "Time zone name to enter"], [
 ["NSW, ACT, VIC (standard)", "Australia/Sydney · Australia/Melbourne"], ["QLD (no daylight saving)", "Australia/Brisbane"],
 ["SA · NT", "Australia/Adelaide · Australia/Darwin"], ["WA", "Australia/Perth"], ["TAS", "Australia/Hobart"],
 ["Lord Howe Island", "Australia/Lord_Howe"], ["New Zealand", "Pacific/Auckland"], ["ZULU only", "UTC"]])}
<p>Any IANA time zone name is accepted (e.g. Asia/Singapore); the tool and the terminal both reject unknown names.</p>
<h3>Language</h3>
<p>GrayGuse 1.1 is available in <b>English (Australian)</b> only. Record language requests in 8.2 with “language” as the change; they are delivered as a new GrayGuse version when one exists, through the same signed update.</p>
""")

# ---------------------------------------------------------------- 8 Records
M.sec(8, "Update key register and request & signing record", f"""
<p>Write every signing key and every signed request here, by hand. The <b>key fingerprint</b> and <b>signature check</b> are printed by the signing tool (and kept in signing-record.csv). Together with the terminal's list of applied requests (SysFunc › Maintenance) this shows who changed what, when, and with which key.</p>
""")
M.sub("s8-1", "8.1 Update key register", table(["Key fingerprint (16 characters)", "Created", "Held by (name, PC)", "Installed on (Terminal IDs)", "Retired (date, reason)"], [["", "", "", "", ""]] * 6, "record"))
M.sub("s8-2", "8.2 Request and signing record", table(
    ["Date", "Request ref.", "User no.", "Change requested", "Terminal ID", "Approved by", "Key fingerprint", "Signature check", "Signed by", "Applied (date, init.)"],
    [["", "", "", "", "", "", "", "", "", ""]] * 16, "record sign") + "<p class='small'>Continue on further copies of this page. Never write passwords, passphrases or usernames in this record.</p>")
M.sub("s8-3", "8.2 (continued)", table(
    ["Date", "Request ref.", "User no.", "Change requested", "Terminal ID", "Approved by", "Key fingerprint", "Signature check", "Signed by", "Applied (date, init.)"],
    [["", "", "", "", "", "", "", "", "", ""]] * 18, "record sign"))

# ---------------------------------------------------------------- 9 Zeroise
M.sec(9, "Zeroise, failed sign-ins and recovery", f"""
{table(["Event", "What the terminal does"], [
 ["F10 held 3 s and confirmed (signed in)", "GrayGuse stops all links, the root helper destroys every key slot of the encrypted disk, overwrites the encryption header (first 32 MiB) and powers the terminal off immediately. The data can never be decrypted again."],
 ["Zeroise from the sign-in screen", "As above, but only after a correct <b>Disk Passphrase</b>. Three wrong passphrases lock this for 5 minutes."],
 ["Three wrong GrayGuse sign-ins", "GrayGuse closes and restarts with the counter reset. Nothing is deleted."],
 ["Phone app ZEROISE", "Wipes the app's data on that phone only; the terminal is not affected. Remove the phone in SysFunc › Companion devices."]])}
<h3>After a zeroise</h3>
{steps("On power-on the terminal cannot unlock its disk (any passphrase is refused, or it shows no operating system).",
       "Reinstall: section 3.3 and 3.4 (the firmware from 3.2 stays).",
       "Restore a backup if one exists and is authorised (5, Backups); otherwise the administrator provisions users from scratch.",
       "Pair the phones again and record the reinstallation in section 13.")}
{note("warn", "WARNING.", "Test zeroise only on a terminal set aside for testing. There is no undo.")}
<h3>Returning a terminal to ChromeOS</h3>
<p>Run the MrChromebox firmware script from a Linux live USB and choose <i>Restore stock firmware</i> with the backup made in 3.2, then use a ChromeOS recovery stick. This erases GrayGuse.</p>
""")

# ---------------------------------------------------------------- 10 How it works
M.sec(10, "How the terminal is put together", f"""
{table(["Part", "Detail"], [
 ["Firmware", "MrChromebox coreboot UEFI (Full ROM)."],
 ["Operating system", "Debian 13 (trixie), minimal; encrypted LVM (LUKS2) with root and swap inside."],
 ["Start", "Disk Passphrase in the initramfs → getty on tty1 signs in <b>grayguse</b> automatically → <code>~/.bash_profile</code> runs <b>cage</b> (Wayland kiosk) with <code>/opt/GrayGuse/grayguse</code>. If GrayGuse exits, it is started again. tty2: login for ggtech. Other consoles disabled; Ctrl+Alt+Del disabled."],
 ["Keys", "<b>keyd</b> maps the top row to F1–F10 (<code>/etc/keyd/default.conf</code>); GrayGuse also understands the original key codes if keyd is not running."],
 ["Root helper", "<code>/usr/lib/grayguse/gg-root</code>, the only command the grayguse account may run as root (<code>/etc/sudoers.d/grayguse</code>): Disk Passphrase check (stdin only), zeroise, isolate/restore, Bluetooth on/off, time zone, maintenance console, signed package install."],
 ["Permissions", "polkit rule <code>/etc/polkit-1/rules.d/50-grayguse.rules</code>: mount/eject removable media, power off/restart/suspend, network control."],
 ["Firewall", "nftables (<code>/etc/nftables.conf</code>): all incoming traffic blocked except DHCP, ICMP, phone link TCP/UDP 1716 and TCP 1716–1764, UAV bridge TCP 18450–18460, companion link TCP 18470–18480."],
 ["Terminal record", "<code>/etc/grayguse/terminal.json</code> (Terminal ID, standard time zone); <code>/etc/grayguse/update-key.pem</code> (public update key)."],
 ["GrayGuse data", "<code>/home/grayguse/GRAYGUSE PC</code> (files) and <code>/home/grayguse/.config/GrayGuse</code> (users, settings, logs, applied requests in terminal-state.json)."],
 ["Power", "logind: lid closed → suspend; power key → power off; sleep key ignored."]], "trouble")}
""")

# ---------------------------------------------------------------- 11 Hardware
M.sec(11, "Peripherals, wiring and reorder parts", f"""
<h3>Reorder parts and peripherals</h3>
<p>Exact replacement products. Order only these models so drivers, cables and settings stay valid. NSNs are GrayGuse internal codification numbers (illustrative).</p>
{parts_table()}
<h3>Radio operating modes</h3>
<p>The radio has one K1 accessory socket, so one cable is fitted at a time.</p>
{table(["Mode", "Wiring", "Talk / listen"], [
 ["<b>Through the terminal</b> (transcription, logging)", "Radio K1 → AIOC → hub. Headset → aux-NATO downlead → terminal headset socket (3.5 mm).", "F4 or PUSH TO TALK keys the radio; the headset carries received audio and your microphone."],
 ["<b>Direct</b> (terminal off or away)", "Radio K1 → U-94 PTT → aux-NATO downlead → headset.", "U-94 button keys the radio; nothing is transcribed."]])}
<p>Settings in Coms › Radio interface: audio IN and OUT = <b>All-In-One-Cable</b>, PTT = <b>AIOC cable (DTR)</b>; radio VOX off. If the radio transmits continuously after connecting, unplug the AIOC and check the PTT setting.</p>
<h3>Compatible radios</h3>
{radios_table()}
<h3>Compatible aircraft (GrayGuse Terminal Lite, DJI Mobile SDK v5)</h3>
{drones_table()}
<h3>RTL-SDR antenna</h3>
<p>Antenna outside the case, high and clear. Dipole arm lengths: 1090 MHz ≈ 6.9 cm (vertical); 162 MHz ≈ 46 cm (vertical); 137 MHz ≈ 53 cm per arm in a 120° V, horizontal, for weather satellites.</p>
<h3>Connection ranges and limitations</h3>
{ranges_table()}
<h3>Battery, RF and regulatory warnings</h3>
{REGULATORY}
""")

# ---------------------------------------------------------------- diagrams (pasted in later)
for i, t in enumerate(["Plate 1 – Terminal cross-section (case closed)", "Plate 2 – Terminal and peripherals cross-section (case open, connected)", "Plate 3 – Wiring diagram (radio, headset, GNSS, SDR, power)"], 1):
    M.sub(f"s11-p{i}", t, f'<div class="box">Paste {t.split(" – ")[0].lower()} here.<br><br>Diagram reference: ____________ &nbsp; Issue: ____ &nbsp; Checked: ____________</div>')

# ---------------------------------------------------------------- 12 Troubleshooting
tr = [
 ["Firmware script shows Fw WP: Enabled", "Battery still connected.", "Disconnect the battery (3.2 a) and run on the charger."],
 ["No boot after firmware (black screen)", "Interrupted flash.", "Do not power off repeatedly; contact a firmware specialist with the stock backup."],
 ["Installer does not see Wi-Fi", "Missing firmware on an old ISO.", "Use the current Debian 13 netinst ISO (includes non-free firmware)."],
 ["Setup stops: disk is not encrypted", "Wrong partitioning choice.", "Reinstall Debian with <i>Guided – use entire disk and set up encrypted LVM</i>."],
 ["Setup stops at a package", "No internet or mirror problem.", "Check <code>ping deb.debian.org</code>; run the script again."],
 ["After restart: text login instead of GrayGuse", "Autologin or GrayGuse not installed.", "<code>systemctl cat getty@tty1</code>; <code>dpkg -l grayguse</code>; run the setup again."],
 ["GrayGuse black screen after start", "Graphics / Wayland problem.", "Console: <code>journalctl -b -u getty@tty1</code>; check <code>/home/grayguse/.config/GrayGuse/logs</code>."],
 ["Top row does volume/brightness", "keyd not running.", "<code>sudo systemctl status keyd</code>; <code>sudo systemctl restart keyd</code>; check with <code>sudo keyd monitor</code>."],
 ["No sound / no internal microphone", "Chromebook audio configuration missing.", "Run <code>bash setup-audio.sh</code> again (internet needed) and restart."],
 ["WLAN shows nothing in GrayGuse", "Interface still managed by /etc/network/interfaces.", "<code>nmcli device</code> must show wlan0 as managed; run the setup again; restart."],
 ["F3 or Bluetooth reports HELPER FAILED", "Root helper or sudoers missing.", "<code>sudo -l -U grayguse</code> must list gg-root; reinstall with the setup script."],
 ["Zeroise from sign-in says INCORRECT DISK PASSPHRASE with the right one", "crypttab does not name the disk.", "<code>cat /etc/crypttab</code>; <code>journalctl -t gg-root</code>."],
 ["Update not found", "Folder not at the top of the drive, or drive not mounted.", "GRAYGUSE-UPDATE must be at the top level; check <code>ls /media/grayguse/</code>."],
 ["GPS not found", "Receiver name not recognised.", "<code>ls /dev/serial/by-id/</code> – the name must contain u-blox, GPS or GNSS (use a listed receiver)."],
 ["SatSystem: RTL-SDR NOT FOUND", "Dongle not recognised or used by another program.", "<code>lsusb</code> (0bda:2838); <code>sudo systemctl disable --now dump1090-mutability</code>; replug."],
 ["SatSystem: DECODER NOT INSTALLED", "Program missing.", "Install AIS-catcher / SatDump (Peripheral Software); aircraft: <code>sudo apt install dump1090-mutability</code>."],
 ["Map installer: MAP TOOL MISSING", "Damaged installation.", "Reinstall the GrayGuse package (signed update)."],
 ["Drive letters missing", "Drive assignment skipped, or drives replaced.", "Assignment returns only after a reinstallation; issue the same drives (filesystem ID) or reinstall."],
 ["AIOC PTT N/A", "Serial permission.", "<code>id grayguse</code> must include dialout; run the setup again."],
 ["AI: RUNTIME FAILED TO START", "Wrong llama.cpp build.", "Use the Linux x64 build (not Windows, not ARM); all its files in runtime/."],
 ["Clock wrong", "No network time.", "<code>timedatectl</code>; connect to a network once; time zone per 7."]]
M.sec(12, "Technician troubleshooting", table(["Symptom", "Likely cause", "Remedy"], tr, "trouble"))

# ---------------------------------------------------------------- trade marks
M.sec(13, "Trade marks, logos and attributions", logos_html("Also: Anker, Samsung, SanDisk (Western Digital), Pelican, GL.iNet, u-blox, Navisys, Baofeng, Quansheng, Retevis, TYT, Wouxun, Kenwood, Z Tactical, RTL-SDR Blog, MrChromebox (coreboot), Protomaps, NSW Spatial Services, Celestrak."))

# ---------------------------------------------------------------- 13 Record
M.sec(14, "Installation and service record", table(["Date", "Terminal ID", "S/N", "Work (install / reinstall / update / repair)", "Version", "Update key fingerprint", "Technician", "Init."], [["", "", "", "", "", "", "", ""]] * 14, "record") + f"""
<h3>Document information</h3>
{table(["", ""], [["Title", "GrayGuse F-TERMINAL 1515 Administration and Technician's Manual"], ["Applies to", f"GrayGuse {VER} – {MILESTONE} (Linux terminal); Windows Test Environment 26.1.1-beta.6 where stated"], ["Issue", ISSUE], ["Handling", MARK], ["Language", "English (Australian)"]], "narrow")}
""")

if __name__ == "__main__":
    import hb_common
    hb_common.CSS += """
table.sign { font-size: 7.2pt; } table.sign th { padding: 1mm 1mm; } table.sign td { height: 8.5mm; }
code { font-family: 'Liberation Mono', 'Courier New', monospace; font-size: 8.3pt; background: #eee; padding: 0 0.6mm; }
"""
    M.build()
