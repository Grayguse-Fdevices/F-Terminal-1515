# Security – beta

## Credentials
- No credentials are in the source code or repository. User 1 is created on the first-run provisioning screen.
- Passwords: scrypt (N=65536, r=8, p=1, 16-byte salt), constant-time comparison.
- Usernames: stored only as HMAC-SHA-256 digests with a per-install salt.
- Encryption key: separate passphrase per user; derives (scrypt) a key that wraps a random 256-bit
  data key with AES-256-GCM. The data key is what will encrypt Medical Logs and other sensitive data.
- Nothing secret is logged. The UI shows only "User N".

## Known weaknesses (beta)
- **Numeric passwords are weak against offline attack.** Someone with a copy of users.json can try
  every 7-digit password in hours. The password is a sign-in gate; the **encryption key** (longer
  passphrase) is what protects data at rest.
- "USER NOT FOUND" vs "INCORRECT PASSWORD" tells an attacker which usernames exist (accepted, D5).
- The 3-attempt limit is per process (approved): restarting resets it. It deters casual guessing only.
- Anyone who can run the exe on a machine with **no** users.json sees the provisioning screen.
- The exe is unsigned. Windows does not protect `%APPDATA%\GrayGuse` from other processes running as the same Windows user.

## Zeroisation (not active in beta)
Planned scope when enabled:
- **Deleted:** every user's wrapped data key (crypto-erase – encrypted data becomes unreadable first),
  then users.json(.bak), settings.json, GrayGuse application data and logs.
- **Retained:** Windows, programs, unrelated user files, external/removable drives.
- **Cannot be guaranteed unrecoverable:** SSD wear-levelling remnants, pagefile/hibernation file,
  Windows backups/restore points/cloud sync copies, any data copied out of GrayGuse.
- The approved policy "anyone other than the three users who attempts to get in wipes the drive"
  is **not implemented**. A whole-drive wipe belongs in the Linux build (e.g. LUKS header/key-slot erase)
  and needs explicit design review because it is an easy denial-of-service.

## Beta 2
- **Medical logs** are stored as `medical\logs\<id>.gglog`: AES-256-GCM with the owner's data key (unwrapped only by that user's encryption key), log id + owner bound as authenticated data. Each user sees only their own logs. The key is held in memory only while Medical Logs is open; it is wiped when the tab is left, after 10 minutes idle, and at sign-out.
- **PDF export is unencrypted** by design (approved). Every page carries `[SEC=OFFICIAL - SENSITIVE MEDICAL DATA]` in the header and footer and the export is logged. Delete exports when no longer needed.
- **Notes, routes, calculations, timers, calendar** are plain files in `C:\GRAYGUSE PC` (marked `[SEC=OFFICIAL]`), readable by anyone with access to the PC.
- **File access** from the UI is limited to `C:\GRAYGUSE PC` and removable drives; writes/deletes only inside GRAYGUSE PC; folders cannot be deleted from GrayGuse.
- **Local LLM** listens on 127.0.0.1 only. Its answers can be wrong – reference use only.
- **Weather/elevation** requests send coordinates to Open-Meteo when online; blocked while F3 is engaged.

## Beta 3
- **User management:** only the admin (user 1) can create users. New users get their own data key; shared keys (contacts) are wrapped for them with their data key (key slots) – the admin's key is never shown to them.
- **Shared contacts** (`office\contacts.ggvault`): AES-256-GCM with a random shared key; each user's slot is unlocked by their own encryption key. Losing every user's key loses the contacts.
- **Phone link (KDE Connect):** pairing must be accepted on both devices; the peer's certificate fingerprint is pinned at pairing and checked on every connection (mutual TLS). Messages and call actions only go to paired phones. Listening ports: UDP 1716, TCP 1716–1764 (local network). F3 stops it.
- **Signal (signal-cli):** unofficial client; GrayGuse is a linked device of the phone's Signal account. The signal-cli data folder (in the GrayGuse data folder) holds the linked-device keys – protect the PC accordingly. Messages are not written to disk by GrayGuse.
- **Internet Browser:** in-memory session (no history, cookies or cache survive CLOSE BROWSER, sign-out or restart); camera, microphone, location, notifications, USB/serial/HID and every other permission denied; scripted pop-ups blocked; only http/https; insecure pages flagged; downloads are saved, never opened automatically; F3 blocks it completely (including localhost). The user agent does not advertise Electron/GrayGuse.
- **F3 isolation tasks** run as SYSTEM and only enable/disable network adapters listed in their own state file; installing them needs one elevated run of `SETUP-NETWORK-ISOLATION`.
- **Image annotations** (`*.ggann.json`) and annotated exports are plain files in GRAYGUSE PC.

## Beta 4
- **UAV link** (ports 18450–18460): TLS WebSocket; the pairing QR carries a one-time token and the certificate SHA-256, which the bridge pins. One bridge at a time; F3 and sign-out stop it. Commands are clamped to −1…1; drop requires a double press.
- **Companion link** (ports 18470–18480): one-time pairing code (10 min) → per-device token stored as a SHA-256 hash; devices removable in SysFunc. FT1515 gets only the overview (no user data). Lite users authenticate with their password (3 attempts per connection, separate from the terminal's sign-in guard) and receive only their own wrapped data key; medical logs are exchanged as AES-256-GCM envelopes bound to id and owner; the terminal refuses envelopes for another owner. F3 stops the server.
- **Phone storage**: data key never stored; encryption key asked whenever Medical Logs opens; offline sign-in uses a scrypt verifier. ZEROISE wipes all app data and locks the screen if allowed.
- **Speech**: transcription runs locally; audio clips are written to a temporary folder and deleted after transcription.
- **Dependencies**: MapLibre GL 6.14 (fixes GHSA-jrc7-96c5-q579); ws 8.21.3. Remaining audit findings are in build/test tools only (vitest, minimatch in electron-builder, uuid in @capacitor/cli) and are not shipped.
