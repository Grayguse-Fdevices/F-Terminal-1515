#!/bin/bash
# GrayGuse 26.1.1 – Chromebook speakers and microphones (Jasper Lake / SOF). Chromebook audio needs extra
# configuration files that Debian does not ship; the community "chromebook-linux-audio" script installs them.
# Run as the MAINTENANCE account WITHOUT sudo (it asks for your password itself). Needs internet. Then reboot.
set -euo pipefail
[[ $(id -u) -ne 0 ]] || { echo "Run WITHOUT sudo (as the maintenance account)."; exit 1; }
sudo apt-get install -y git python3
W=$(mktemp -d)
git clone --depth 1 https://github.com/WeirdTreeThing/chromebook-linux-audio "$W/chromebook-linux-audio"
cd "$W/chromebook-linux-audio"
./setup-audio
echo
echo "Audio set up. Restart with:  sudo systemctl reboot"
