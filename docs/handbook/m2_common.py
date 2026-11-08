"""Content shared by the Milestone 2 (26.1.1) manuals: peripherals and parts (with illustrative NSNs), compatible
radios and drones, connection ranges, regulatory warnings, and trade marks / logos / attributions."""
from hb_common import IMG, table, note, ul

VER = "26.1.1"
MILESTONE = "Milestone 2 (Field Tested)"

# ---------------------------------------------------------------- peripherals and reorder parts
# (item, exact replacement product, manufacturer store page, NSN, qty per kit, required?)
PARTS = [
 ["Terminal (computer)", "Dell Chromebook 3110 2-in-1, reg. model P30T, type P30T002 – installed as F-TERMINAL 1515", "dell.com/en-au/shop/dell-laptops/chromebook-3110-2-in-1", "7010-66-151-5153", "1", "Required"],
 ["Terminal power adapter", "Dell 65 W USB-C AC adapter (as supplied with the Chromebook 3110)", "dell.com/en-au/shop/accessories (search: 65W USB-C adapter)", "6130-66-151-5201", "1", "Required"],
 ["Terminal battery", "Dell 3-cell 42 Wh battery for Chromebook 3110 (order by service tag)", "dell.com/support › Parts", "6140-66-151-5202", "spare", "Required"],
 ["Hard case", "Pelican 1495 Protector laptop case (or as issued)", "pelican.com/au/en/product/cases/protector/1495", "8145-66-151-5203", "1", "Required"],
 ["USB-C hub", "Anker 555 USB-C Hub (8-in-1), model A8352: 100 W PD in, 2× USB-A, USB-C data, Gigabit Ethernet, SD + microSD, HDMI", "anker.com/products/a8352", "5998-66-151-5204", "1", "Required"],
 ["Power bank", "Anker 737 Power Bank (PowerCore 24K), model A1289: 140 W USB-C PD, 24 000 mAh / 86.4 Wh", "anker.com/products/a1289", "6140-66-151-5205", "1", "Required"],
 ["Radio cable", "AIOC – All-In-One-Cable (skuep design), Kenwood K1 plug, USB-C", "github.com/skuep/AIOC (open hardware; buy from listed makers)", "5995-66-151-5206", "1", "Required for radio"],
 ["Handheld radio", "Baofeng UV-5R (amateur 2 m / 70 cm) – or another radio from the compatible list", "baofengradio.com", "5820-66-151-5207", "1", "Required for radio"],
 ["PTT adapter", "U-94/A PTT adapter with Kenwood K1 two-pin plug, NATO U-174 headset socket", "ztactical.com (U94 PTT, Kenwood)", "5965-66-151-5208", "1", "Optional"],
 ["Headset downlead", "Aux-NATO downlead: NATO U-174/U female to 3.5 mm 4-pole (TRRS) for the terminal headset socket", "ztactical.com (NATO to 3.5 mm adapter)", "5995-66-151-5209", "1", "Optional"],
 ["GNSS receiver", "u-blox 7/8 USB GNSS receiver – Navisys GR-701W (u-blox 7) or VK-162 G-Mouse (u-blox 7)", "navisys.com.tw (GR-701W) · u-blox.com", "5825-66-151-5210", "1", "Required for GPS / SatSystem"],
 ["Travel router", "GL.iNet GL-MT3000 (Beryl AX) Wi-Fi 6 travel router", "gl-inet.com/products/gl-mt3000", "5895-66-151-5211", "1", "Required"],
 ["micro-SD card", "SanDisk Extreme microSDXC 128 GB, UHS-I A2 (D: IMAGE ANALYSE / camera)", "westerndigital.com › SanDisk Extreme microSD", "7045-66-151-5212", "2", "Required"],
 ["Maps SSD (F:)", "Samsung Portable SSD T7 1 TB, USB-C (exFAT) – street map, terrain, NSW imagery", "samsung.com/au/memory-storage/portable-ssd/portable-ssd-t7", "7045-66-151-5213", "1", "Required for imagery"],
 ["AI USB (G:)", "SanDisk Extreme PRO USB 3.2 Solid State Flash Drive 128 GB (exFAT) – model chosen by the technician", "westerndigital.com › SanDisk Extreme PRO USB", "7045-66-151-5214", "1", "Optional"],
 ["SDR receiver", "RTL-SDR Blog V4 R828D (with SMA) – SatSystem aircraft, ships, weather satellites", "rtl-sdr.com/buy-rtl-sdr-dvb-t-dongles", "5821-66-151-5215", "1", "Optional"],
 ["SDR antenna", "RTL-SDR Blog Multipurpose Dipole Antenna Kit (set as 137 MHz V-dipole, 162 MHz or 1090 MHz)", "rtl-sdr.com (dipole antenna kit)", "5985-66-151-5216", "1", "Optional (with SDR)"],
 ["Update / transfer USB", "SanDisk Ultra Fit USB 3.2 32 GB (signed updates, map packs to transfer)", "westerndigital.com › SanDisk Ultra Fit", "7045-66-151-5217", "1", "Admin"],
]
PARTS_HEAD = ["Item", "Exact replacement product", "Manufacturer store page", "NSN", "Qty", "Status"]

def parts_table():
    return table(PARTS_HEAD, PARTS, "parts")

# ---------------------------------------------------------------- compatible equipment
RADIOS = [
 ["Baofeng UV-5R, UV-5R Plus, UV-5RA, BF-F8HP, UV-82, BF-888S", "Kenwood K1 two-pin", "Yes – plug fully home; UV-82 needs the slim K1 plug"],
 ["Quansheng UV-K5, UV-K5(8), UV-K6", "Kenwood K1", "Yes"],
 ["Retevis H-777, RT22; Radioddity GA-2S", "Kenwood K1", "Yes"],
 ["TYT MD-380, MD-UV380 (analogue FM)", "Kenwood K1", "Yes (FM only)"],
 ["Wouxun KG-UV9D, KG-Q10H", "Kenwood K1", "Yes"],
 ["Kenwood TH-D74, TH-K20A, TK-3402", "Kenwood K1", "Yes"],
 ["Radios with other sockets (Motorola M1/M2, Yaesu, Icom)", "—", "Need the AIOC variant or adapter for that radio; untested"],
]
DRONES = [
 ["DJI Mini 3, Mini 3 Pro", "DJI RC-N1 / RC-N2 with Android phone", "Supported"],
 ["DJI Mini 4 Pro", "DJI RC-N2 with Android phone", "Supported (check DJI's current MSDK list)"],
 ["DJI Mavic 3 Enterprise (3E, 3T, 3M)", "DJI RC Pro Enterprise", "Supported"],
 ["DJI Matrice 30 / 30T", "DJI RC Plus", "Supported"],
 ["DJI Matrice 300 RTK, 350 RTK", "DJI RC Plus / Smart Controller Enterprise", "Supported"],
 ["DJI Matrice 4E / 4T", "DJI RC Plus 2", "Supported (check DJI's current MSDK list)"],
 ["DJI Mavic Pro, Mavic 2, Mavic 3 (consumer), Air 2S, Air 3, Avata", "—", "Not supported by DJI Mobile SDK v5"],
]
def radios_table(): return table(["Radio", "Accessory socket", "With the AIOC"], RADIOS)
def drones_table(): return table(["Aircraft", "Controller", "GrayGuse"], DRONES)

# ---------------------------------------------------------------- ranges
RANGES = [
 ["WLAN (terminal ↔ travel router)", "100–150 m line of sight; 30–50 m through buildings", "Walls, vehicles and the closed Pelican case reduce it; 2.4 GHz passes foliage better than 5 GHz; keep the router high."],
 ["Phone hotspot (instead of router)", "10–30 m", "Phone body and pockets absorb the signal; battery drain on the phone."],
 ["Companion link / UAV bridge (Lite)", "Same as the WLAN or hotspot in use", "Phones must stay on the same network as the terminal; F3 cuts it at once."],
 ["Bluetooth", "About 10 m", "Bodies, water and metal block it."],
 ["Ethernet (hub port)", "100 m of Cat5e/Cat6 cable", "—"],
 ["DJI controller ↔ aircraft", "Mini 3/4: up to 6–10 km unobstructed (DJI figure); in practice the CASA visual-line-of-sight limit applies", "Trees, ridges, buildings and interference shorten it sharply; the aircraft returns home on link loss."],
 ["Handheld UHF/VHF radio (5 W)", "2–5 km open or rolling ground; ~1 km dense bush or town; 10+ km hill-top to hill-top", "Terrain and vegetation dominate; raise the antenna; repeaters extend range; body shielding with the radio on a belt."],
 ["HF (if fitted)", "NVIS 0–500 km; skywave further", "Depends on frequency, time of day and propagation."],
 ["GNSS (USB receiver)", "Global – needs sky view", "Dense canopy, gorges and buildings degrade accuracy (5–15 m or worse); no fix indoors or inside the closed case; first fix 30 s – 5 min."],
 ["RTL-SDR – aircraft (ADS-B 1090 MHz)", "50–150 km to aircraft at altitude with an outdoor antenna; 20–50 km indoors", "Line of sight only; low aircraft and terrain shadow are lost first."],
 ["RTL-SDR – ships (AIS 162 MHz)", "20–40 km over water from an elevated antenna", "Line of sight; hills and the earth's curve limit it."],
 ["RTL-SDR – weather satellites (137 MHz)", "Passes above about 20° elevation, 10–15 minutes each", "Needs open sky and a V-dipole antenna; trees and buildings cause gaps in the picture."],
 ["Cellular (phone link)", "The phone's own mobile coverage", "Phone link works across the local network only."],
]
def ranges_table(): return table(["Connection", "Typical range", "Limitations"], RANGES, "trouble")

# ---------------------------------------------------------------- regulatory and battery warnings
REGULATORY = f"""
{note("warn", "WARNING – LITHIUM-ION BATTERIES.", "The terminal, power bank, radio and phones contain lithium-ion batteries. Do not crush, puncture, open, short-circuit, burn or immerse them. Charge only between 0 °C and 35 °C with the supplied or listed chargers. Stop using a battery that is swollen, hot, leaking or smells – move it outdoors away from anything flammable. Never leave batteries charging unattended in a closed vehicle or case. Airlines: power banks up to 100 Wh in cabin baggage only (the listed 86.4 Wh bank qualifies), never in checked baggage. Dispose of batteries through a battery recycling point, never household waste.")}
{note("warn", "WARNING – RADIO-FREQUENCY EXPOSURE.", "Hold a transmitting radio at least 2.5 cm from the face and body and keep transmissions short. Do not transmit near blasting caps, explosive atmospheres or fuel being dispensed; switch radios off where signs require it (hospitals, aircraft). The terminal's WLAN and Bluetooth meet RF-exposure limits only at the normal working distance – do not use the terminal pressed against the body.")}
{note("warn", "WARNING – RADIO LICENSING (ACMA).", "Transmitting requires the correct licence: UHF CB (476–477 MHz) is covered by the Citizen Band Radio Stations Class Licence only with equipment compliant with AS/NZS 4365; amateur bands need an amateur licence and call sign; other frequencies need an apparatus licence. Many low-cost handhelds are not approved for UHF CB. Receiving aircraft (ADS-B), ships (AIS) and weather satellites is permitted; information from other radio communications must not be passed on or used except as the Radiocommunications Act allows.")}
{note("warn", "WARNING – DRONES (CASA).", "Fly under CASA rules: registration and operator accreditation (or RePL/ReOC for work), 120 m maximum height, visual line of sight, at least 30 m from people, not over populous areas or within 5.5 km of a controlled aerodrome unless authorised, daylight only unless approved. Check no-fly zones with a CASA-verified app before every flight. Some organisations restrict DJI equipment – follow your organisation's policy.")}
{note("caution", "CAUTION – ELECTRICAL AND ENVIRONMENT.", "Use the listed 65 W USB-C adapter or power bank. Operating temperature 0–35 °C; storage −20–45 °C. The terminal is not waterproof – keep the case closed in rain and dust; let a wet terminal dry fully before charging. The firmware and system of the computer have been replaced for GrayGuse; the computer maker's compliance marking applies to the hardware as supplied.")}
{note("caution", "CAUTION – HEARING AND VISION.", "Set headset volume low before keying or receiving. Zeroise and some warnings flash red; users sensitive to flashing light should look away.")}
{note("info", "NOTE – NAVIGATION AND PRIVACY.", "GNSS positions, maps and routes are aids, not a sole means of navigation. Photos, recordings, transcripts and medical logs may contain personal information – handle them under the Privacy Act and your organisation's rules.")}
"""

# ---------------------------------------------------------------- logos and attributions
LOGOS = [
 ("github", "GitHub", "GitHub and the Invertocat logo are trade marks of GitHub, Inc. Code hosting and downloads."),
 ("anthropic", "Anthropic", "Anthropic and its logo are trade marks of Anthropic PBC."),
 ("claude", "Claude", "Claude and the Claude logo are trade marks of Anthropic PBC. Claude (AI model by Anthropic) wrote GrayGuse's software and manuals to the founder's specification."),
 ("signal", "Signal", "Signal and the Signal logo are trade marks of Signal Technology Foundation. GrayGuse uses the independent signal-cli client."),
 ("android", "Android", "Android is a trade mark of Google LLC. The Android robot is reproduced or modified from work created and shared by Google and used according to the Creative Commons 3.0 Attribution Licence."),
 ("google", "Google", "Google is a trade mark of Google LLC (Android, Chromebook platform)."),
 ("duckduckgo", "DuckDuckGo", "DuckDuckGo and its logo are trade marks of Duck Duck Go, Inc. Browser search uses DuckDuckGo Lite."),
 ("dji", "DJI", "DJI is a trade mark of SZ DJI Technology Co., Ltd. GrayGuse uses the DJI Mobile SDK under DJI's developer terms."),
 ("dell", "Dell", "Dell and the Dell logo are trade marks of Dell Inc. The terminal is built on Dell Chromebook 3110 2-in-1 hardware."),
 ("linux", "Linux", "Linux® is the registered trade mark of Linus Torvalds. Tux © Larry Ewing (lewing@isc.tamu.edu), created with The GIMP."),
 ("debian", "Debian", "Debian is a registered trade mark of Software in the Public Interest, Inc. The Debian Open Use Logo is used under its licence."),
 ("kde", "KDE", "KDE® and the K Desktop Environment logo are registered trade marks of KDE e.V. GrayGuse implements the KDE Connect protocol."),
 ("openstreetmap", "OpenStreetMap", "OpenStreetMap and the magnifying-glass logo are trade marks of the OpenStreetMap Foundation. Map data © OpenStreetMap contributors (ODbL)."),
 ("electron", "Electron", "Electron is a project of the OpenJS Foundation; logo used for identification."),
 ("react", "React", "React and the React logo are trade marks of Meta Platforms, Inc."),
]
def logos_html(extra=""):
    cells = "".join(f'<div><img src="file://{IMG}/logos/{k}.png" alt=""><b>{n}</b><br>{t}</div>' for k, n, t in LOGOS)
    return f"""<div class="logos">{cells}</div>
<p class="small">Logos are reproduced only to identify the companies and products GrayGuse works with or credits. GrayGuse is a <b>non-commercial concept</b> and is not affiliated with, sponsored or endorsed by any of these organisations. Logo image files were obtained from Wikimedia Commons / Wikipedia (source pages listed in docs/handbook/img/logos/SOURCES.json). All other trade marks belong to their owners. {extra}</p>"""
