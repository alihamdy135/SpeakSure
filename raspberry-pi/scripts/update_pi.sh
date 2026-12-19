#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd -- "$repo_root"
if [ -r /proc/device-tree/model ] && grep -q 'Raspberry Pi' /proc/device-tree/model; then
  printf '%s\n' 'Run this transfer command in the Fedora laptop terminal, not inside Pi SSH.' >&2; exit 1
fi
local_setup=raspberry-pi/installation/07_Connection_and_Setup
local_client=raspberry-pi/device-client/submit_attempt.py
pi_setup=SpeakSure_Pi_Install/07_Connection_and_Setup
pi_client=SpeakSure_Pi_Install/05_Website/device
if [[ ${1:-} == --lcd-only ]]; then
  host=${2:-speak.local}
  if [[ ! $host =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]; then
    printf '%s\n' 'Use the Pi IPv4 address or hostname after --lcd-only.' >&2; exit 1
  fi
  target="speak@$host"
  ssh -F /dev/null "$target" "mkdir -p '$pi_setup' '$pi_client'"
  scp -F /dev/null "$local_setup"/{run_device.py,device_worker.py} "$target:$pi_setup/"
  scp -F /dev/null "$local_client" "$target:$pi_client/submit_attempt.py"
  ssh -F /dev/null -t "$target" 'sudo systemctl restart speaksure-device && systemctl is-active speaksure-device'
  exit
fi
target=speak@speak.local
if [ ! -s .speaksure-private/pi-device.env ]; then printf '%s\n' 'Private Pi configuration is missing.' >&2; exit 1; fi
ssh -F /dev/null "$target" "mkdir -p '$pi_setup' '$pi_client'"
scp -F /dev/null "$local_setup"/{run_device.py,device_worker.py,install_startup.sh} "$target:$pi_setup/"
scp -F /dev/null "$local_client" "$target:$pi_client/submit_attempt.py"
scp -F /dev/null .speaksure-private/pi-device.env "$target:$pi_setup/device.env"
ssh -F /dev/null -t "$target" "bash ~/$pi_setup/install_startup.sh"
