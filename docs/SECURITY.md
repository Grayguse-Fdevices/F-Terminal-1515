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
