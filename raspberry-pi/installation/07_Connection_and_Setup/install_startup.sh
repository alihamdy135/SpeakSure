#!/usr/bin/env bash
set -euo pipefail
if [ ! -r /proc/device-tree/model ] || ! grep -q 'Raspberry Pi' /proc/device-tree/model; then
  printf '%s\n' 'Run on the Raspberry Pi.' >&2; exit 1
fi
if [ "$(id -u)" -eq 0 ]; then printf '%s\n' 'Run as your regular Pi user.' >&2; exit 1; fi
cd -- "$(dirname -- "$0")"
base=$(pwd)
if [ ! -s device.env ]; then printf '%s\n' 'Missing device.env.' >&2; exit 1; fi
chmod 600 device.env
python3 -c 'import requests, PIL, spidev, gpiozero'
# The vendor driver was already tested on this Pi. Preserve it.
if [ ! -f "$HOME/speaksure-vendor/LCD_Module_RPI_code/RaspberryPi/python/lib/LCD_1inch28.py" ]; then
  printf '%s\n' 'Vendor LCD driver missing. Stop here and run its standalone test first.' >&2; exit 1
fi
sudo usermod -aG spi,gpio,audio "$USER"
unit=$(mktemp)
trap 'rm -f "$unit"' EXIT
cat > "$unit" <<EOF
[Unit]
Description=SpeakSure microphone and LCD device
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=$USER
SupplementaryGroups=spi gpio audio
WorkingDirectory=$base
EnvironmentFile=$base/device.env
Environment=PYTHONUNBUFFERED=1
ExecStart=/usr/bin/python3 -u "$base/device_worker.py" --lcd
Restart=always
RestartSec=8
UMask=0077

[Install]
WantedBy=multi-user.target
EOF
sudo install -m 644 "$unit" /etc/systemd/system/speaksure-device.service
sudo systemd-analyze verify /etc/systemd/system/speaksure-device.service
sudo systemctl daemon-reload
sudo systemctl enable speaksure-device.service
sudo systemctl restart speaksure-device.service
sleep 3
sudo systemctl is-active --quiet speaksure-device.service
sudo systemctl --no-pager --full status speaksure-device.service
printf '%s\n' 'Device service installed. Logs: sudo journalctl -u speaksure-device -n 40 --no-pager'
