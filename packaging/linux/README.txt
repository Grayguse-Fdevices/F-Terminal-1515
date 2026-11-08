GRAYGUSE 26.1.1 – INSTALL USB (F-TERMINAL 1515, Dell Chromebook 3110)
====================================================================
AUTHORISED TECHNICIANS ONLY. Full steps: Administration and Technician's Manual, chapter "Installing".

Contents
  grayguse_<version>_amd64.deb   GrayGuse for Debian 13
  setup-grayguse.sh              turns the fresh Debian install into the terminal
  setup-audio.sh                 Chromebook speakers/microphones (once, needs internet)
  gg-root, files/                root helper and system settings (installed by the setup script)
  update-key.pem                 YOUR public update key – copy it here before installing
                                 (made with MAKE-SIGNING-KEY.cmd on the administrator's PC)

Short version
  1. Firmware: MrChromebox UEFI Full ROM (write protection off).          [manual 3.2]
  2. Debian 13 netinst, "Guided – use entire disk and set up encrypted LVM",
     the DISK PASSPHRASE, no desktop, only "standard system utilities".   [manual 3.3]
  3. Sign in as the maintenance account, mount this USB, then:
        sudo bash setup-grayguse.sh
        bash setup-audio.sh
        sudo systemctl reboot                                             [manual 3.4]
  4. Power on → Disk Passphrase → GrayGuse first-run setup (administrator).

Never put the PRIVATE signing key on this USB or on the terminal.
