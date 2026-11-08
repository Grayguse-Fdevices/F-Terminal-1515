#!/bin/bash
# GrayGuse 1.1 – turns a fresh Debian 13 (encrypted LVM, no desktop) into the GrayGuse F-TERMINAL 1515.
# Run as root from the GrayGuse install USB:   sudo bash /media/<usb>/GRAYGUSE-1.1-INSTALL/setup-grayguse.sh
# Needs a network connection (apt). Safe to run again (e.g. after replacing a file).
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
B=$(dirname "$(readlink -f "$0")")
say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
warn() { printf '\033[33mWARNING: %s\033[0m\n' "$*"; }
die() { printf '\033[31mSTOPPED: %s\033[0m\n' "$*"; exit 1; }

[[ $(id -u) -eq 0 ]] || die "run with sudo (as the maintenance account)"
. /etc/os-release
[[ "${ID:-}" == debian && "${VERSION_ID:-}" == 13 ]] || die "needs Debian 13 (found ${PRETTY_NAME:-unknown})"
grep -Eq '^[[:space:]]*[^#[:space:]]' /etc/crypttab 2>/dev/null || die "the disk is not encrypted – reinstall Debian with 'Guided – use entire disk and set up encrypted LVM'"
DEB=$(ls "$B"/grayguse_*_amd64.deb 2>/dev/null | sort -V | tail -n1) || true
[[ -f "$DEB" ]] || die "grayguse_*_amd64.deb not found beside this script"
TECH=${SUDO_USER:-}
[[ -n "$TECH" && "$TECH" != root && "$TECH" != grayguse ]] || die "run this with sudo from the maintenance account you created during the Debian install"

say "1/9 Software sources (main + non-free-firmware)"
if [[ -f /etc/apt/sources.list.d/debian.sources ]]; then
  sed -i -E '/^Components:/ { /non-free-firmware/! s/$/ non-free-firmware/ }' /etc/apt/sources.list.d/debian.sources
fi
if [[ -f /etc/apt/sources.list ]]; then
  sed -i -E '/^deb(-src)? .*debian/ { /non-free-firmware/! s/$/ non-free-firmware/ }' /etc/apt/sources.list
fi
apt-get update

say "2/9 System packages"
PKGS=(sudo cage keyd network-manager bluez rfkill pipewire pipewire-pulse wireplumber brightnessctl udisks2
      cryptsetup openssl jq nftables policykit-1 polkitd systemd-timesyncd locales kbd usbutils
      libgl1-mesa-dri libegl1 libgles2 fonts-liberation fonts-noto-core
      firmware-iwlwifi firmware-sof-signed firmware-intel-graphics firmware-misc-nonfree firmware-realtek alsa-ucm-conf
      rtl-sdr dump1090-mutability)   # optional RTL-SDR peripheral (SatSystem: aircraft)
for p in "${PKGS[@]}"; do
  if apt-cache show "$p" >/dev/null 2>&1; then echo "$p"; else warn "package $p not in this Debian release – skipped"; fi
done > /tmp/gg-pkgs
apt-get install -y --no-install-recommends $(cat /tmp/gg-pkgs)
command -v cage >/dev/null || die "cage (kiosk compositor) did not install"
# dump1090 is started by GrayGuse only when SatSystem asks for it – never as a background service.
systemctl disable --now dump1090-mutability.service >/dev/null 2>&1 || true

say "3/9 GrayGuse $(dpkg-deb -f "$DEB" Version)"
apt-get install -y "$DEB"
[[ -x /opt/GrayGuse/grayguse ]] || die "GrayGuse did not install to /opt/GrayGuse"

say "4/9 Accounts"
if ! id grayguse >/dev/null 2>&1; then useradd -m -s /bin/bash -c "GrayGuse terminal" grayguse; fi
passwd -l grayguse >/dev/null                      # kiosk account: no password, no console sign-in
for g in audio video input dialout plugdev bluetooth netdev render; do getent group "$g" >/dev/null && usermod -aG "$g" grayguse; done
usermod -aG sudo "$TECH"
install -o root -g root -m 0644 "$B/files/bash_profile" /home/grayguse/.bash_profile
echo "Maintenance account: $TECH (console Ctrl+Alt+F2)."

say "5/9 GrayGuse root helper, permissions, keys"
install -d -m 0755 /usr/lib/grayguse /etc/grayguse
install -o root -g root -m 0755 "$B/gg-root" /usr/lib/grayguse/gg-root
install -o root -g root -m 0440 "$B/files/sudoers-grayguse" /etc/sudoers.d/grayguse
visudo -cf /etc/sudoers.d/grayguse >/dev/null || { rm -f /etc/sudoers.d/grayguse; die "sudoers file invalid"; }
install -o root -g root -m 0644 "$B/files/50-grayguse.rules" /etc/polkit-1/rules.d/50-grayguse.rules
install -d -m 0755 /etc/keyd
install -o root -g root -m 0644 "$B/files/keyd-default.conf" /etc/keyd/default.conf
systemctl enable keyd >/dev/null 2>&1 || warn "keyd not enabled – top-row keys use GrayGuse's built-in fallback"

if [[ ! -f /etc/grayguse/terminal.json ]]; then
  ID6=$(sha256sum /etc/machine-id | cut -c1-6 | tr a-f A-F)
  printf '{\n  "terminalId": "FT1515-%s",\n  "installed": "%s",\n  "defaultTimeZone": "Australia/Sydney"\n}\n' "$ID6" "$(date -Iseconds)" > /etc/grayguse/terminal.json
fi
chmod 0644 /etc/grayguse/terminal.json
if [[ -f "$B/update-key.pem" ]]; then
  openssl pkey -pubin -in "$B/update-key.pem" -noout 2>/dev/null || die "update-key.pem is not a public key – never copy the PRIVATE key to the terminal"
  install -o root -g root -m 0644 "$B/update-key.pem" /etc/grayguse/update-key.pem
  echo "Update key installed (fingerprint $(openssl pkey -pubin -in /etc/grayguse/update-key.pem -outform DER | sha256sum | cut -c1-16))."
else
  warn "no update-key.pem in the install folder – signed updates cannot be installed until one is added (see the Administration manual)"
fi

say "6/9 Kiosk start, consoles, power keys"
install -d /etc/systemd/system/getty@tty1.service.d /etc/systemd/logind.conf.d
install -m 0644 "$B/files/autologin.conf" /etc/systemd/system/getty@tty1.service.d/autologin.conf
install -m 0644 "$B/files/logind-grayguse.conf" /etc/systemd/logind.conf.d/grayguse.conf
systemctl enable getty@tty2.service >/dev/null
systemctl mask ctrl-alt-del.target >/dev/null
systemctl set-default multi-user.target >/dev/null
systemctl disable --now ssh.service >/dev/null 2>&1 || true

# The Debian installer configures WLAN in /etc/network/interfaces; NetworkManager (and so GrayGuse) only manages
# interfaces that are NOT listed there. Hand them over (takes effect at the restart; this session stays online).
if grep -Eq '^[[:space:]]*(auto|allow-hotplug|iface)[[:space:]]+(wl|en|eth)' /etc/network/interfaces 2>/dev/null; then
  cp -n /etc/network/interfaces /etc/network/interfaces.debian-installer
  printf 'source /etc/network/interfaces.d/*\n\nauto lo\niface lo inet loopback\n' > /etc/network/interfaces
  echo "Network: WLAN/Ethernet handed to NetworkManager – after the restart connect WLAN in GrayGuse (Coms › WLAN)."
fi

say "7/9 Firewall"
install -m 0644 "$B/files/nftables.conf" /etc/nftables.conf
systemctl enable nftables >/dev/null
nft -c -f /etc/nftables.conf || die "firewall rules invalid"

say "8/9 Region: Australia/Sydney, Australian English, network time"
timedatectl set-timezone Australia/Sydney
sed -i 's/^# *en_AU.UTF-8/en_AU.UTF-8/' /etc/locale.gen && locale-gen >/dev/null
update-locale LANG=en_AU.UTF-8
systemctl enable systemd-timesyncd >/dev/null 2>&1 || true

say "9/9 Quiet boot"
if [[ -f /etc/default/grub ]]; then
  sed -i -E 's/^GRUB_TIMEOUT=.*/GRUB_TIMEOUT=0/; s/^#?GRUB_DISABLE_RECOVERY=.*/GRUB_DISABLE_RECOVERY=true/; s/^GRUB_CMDLINE_LINUX_DEFAULT=.*/GRUB_CMDLINE_LINUX_DEFAULT="quiet loglevel=3"/' /etc/default/grub
  grep -q '^GRUB_DISABLE_RECOVERY' /etc/default/grub || echo 'GRUB_DISABLE_RECOVERY=true' >> /etc/default/grub
  update-grub >/dev/null 2>&1 || warn "update-grub failed"
fi

say "DONE"
cat <<EOT
  Terminal ID : $(jq -r .terminalId /etc/grayguse/terminal.json)
  GrayGuse    : $(dpkg-query -W -f='${Version}' grayguse)
  Next        : speakers/microphone – run   bash $B/setup-audio.sh   (WITHOUT sudo, needs internet, once)
                then restart:   sudo systemctl reboot
  At power-on : type the Disk Passphrase, then GrayGuse starts by itself.
EOT
