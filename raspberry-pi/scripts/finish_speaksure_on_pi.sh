#!/usr/bin/env bash
set -euo pipefail
if [ ! -r /proc/device-tree/model ] || ! grep -q 'Raspberry Pi' /proc/device-tree/model; then
    printf '%s\n' 'Run this script on the booted Raspberry Pi, not the laptop.' >&2; exit 1
fi
if [ "$(id -u)" -eq 0 ]; then
    printf '%s\n' 'Run as your regular Pi user; sudo is used only for package installation.' >&2; exit 1
fi
archive=/boot/firmware/SpeakSure_Pi_Install.zip
if [ ! -f "$archive" ]; then archive=/boot/SpeakSure_Pi_Install.zip; fi
if [ ! -f "$archive" ]; then printf '%s\n' 'SpeakSure_Pi_Install.zip is missing from the boot partition.' >&2; exit 1; fi
sudo apt update
sudo apt install -y unzip
unzip -n "$archive" -d "$HOME"
cd "$HOME/SpeakSure_Pi_Install/07_Connection_and_Setup"
bash install_pi.sh
printf '%s\n' 'Packages and both local models installed. Run sudo reboot, then configure device.env.'
