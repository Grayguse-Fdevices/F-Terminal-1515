GRAYGUSE F-TERMINAL 1515 26.1.1 – LINUX (THE FIELD TERMINAL)
1. Download every file in this folder, then run JOIN-FILES.cmd (Windows) – or on Linux/macOS:
   cat GRAYGUSE-INSTALL-26.1.1.zip.part* > GRAYGUSE-INSTALL-26.1.1.zip
2. GRAYGUSE-INSTALL-26.1.1.zip – unzip onto a USB stick; install the terminal per the Administration and
   Technician's Manual, chapter 3 (firmware, Debian 13, setup-grayguse.sh, setup-audio.sh).
3. GrayGuse-Signing-Tools-26.1.1.zip – for the administrator's Windows PC: MAKE-SIGNING-KEY.cmd and NEW-UPDATE.cmd.
   Copy the public update-key.pem into GRAYGUSE-INSTALL before installing.
An installed terminal is updated with a signed USB update (the .deb inside GRAYGUSE-INSTALL), not by reinstalling.
