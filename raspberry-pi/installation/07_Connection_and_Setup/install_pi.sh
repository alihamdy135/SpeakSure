#!/usr/bin/env bash
set -euo pipefail
# Refuse to install Pi system packages on the laptop or another OS.
if [ ! -r /proc/device-tree/model ] || ! grep -q 'Raspberry Pi' /proc/device-tree/model; then
    printf '%s\n' 'Run this installer on the booted Raspberry Pi, not on your laptop.' >&2
    exit 1
fi
if [ ! -f /etc/debian_version ] || ! command -v raspi-config >/dev/null 2>&1; then
    printf '%s\n' 'Use Raspberry Pi OS Lite (32-bit) for this installer.' >&2
    exit 1
fi
if [ "$(id -u)" -eq 0 ]; then
    printf '%s\n' 'Run as your regular Pi user; the script invokes sudo when needed.' >&2
    exit 1
fi
# Run on the Raspberry Pi as your normal user, after copying the delivery folder.
sudo apt update
sudo apt install -y python3 python3-requests python3-pil python3-numpy python3-spidev python3-gpiozero python3-lgpio alsa-utils espeak-ng fonts-dejavu-core unzip curl
sudo raspi-config nonint do_spi 0
sudo usermod -aG spi,gpio,audio "$USER"
cd -- "$(dirname -- "$0")"
python3 ../03_Raspberry_Pi_Models/predict.py --model ../03_Raspberry_Pi_Models/01_Arabic_NLI/model.json --input ../03_Raspberry_Pi_Models/01_Arabic_NLI/example_input.json
python3 ../03_Raspberry_Pi_Models/predict.py --model ../03_Raspberry_Pi_Models/02_SauLTC/model.json --input ../03_Raspberry_Pi_Models/02_SauLTC/example_input.json
if [ ! -e device.env ]; then
    (umask 077; cp device.env.example device.env)
fi
printf '%s\n' 'Local model smoke tests passed. Edit device.env; reboot before testing SPI/audio.'
