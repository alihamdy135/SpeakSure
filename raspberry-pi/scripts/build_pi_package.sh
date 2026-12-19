#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
source_dir="$repo_root/raspberry-pi/installation"
archive="$repo_root/SpeakSure_Pi_Install.zip"
command -v zip >/dev/null || { printf '%s\n' 'Install zip to package the Pi installer.' >&2; exit 1; }
# Keep the Pi's expected archive root while sourcing the reorganized install tree.
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cp -a -- "$source_dir" "$tmp/SpeakSure_Pi_Install"
cp -- "$repo_root/raspberry-pi/device-client/submit_attempt.py" "$tmp/SpeakSure_Pi_Install/05_Website/device/submit_attempt.py"
(cd -- "$tmp" && zip -qr "$archive" SpeakSure_Pi_Install)
printf 'Created %s\n' "$archive"
