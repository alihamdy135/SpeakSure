#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd -- "$repo_root"
card=/run/media/alihamdi/bootfs
if ! mountpoint -q "$card" || [ ! -f "$card/config.txt" ]; then
    printf '%s\n' 'Expected Raspberry Pi bootfs is not mounted at /run/media/alihamdi/bootfs.' >&2
    exit 1
fi
source_device=$(findmnt -n -o SOURCE --target "$card")
if [ "$source_device" != /dev/mmcblk0p1 ]; then
    printf '%s\n' "Unexpected target device: $source_device. Stopped without copying." >&2
    exit 1
fi
bash raspberry-pi/scripts/build_pi_package.sh
for item in "SpeakSure_Pi_Install.zip" "raspberry-pi/scripts/finish_speaksure_on_pi.sh"; do
    name=${item##*/}
    if [ -e "$card/$name" ]; then
        if ! cmp -s "$item" "$card/$name"; then
            printf '%s\n' "An existing $name differs. Stopped without replacing it." >&2
            exit 1
        fi
    else
        cp --no-clobber -- "$item" "$card/$name"
    fi
    cmp -- "$item" "$card/$name"
done
sync
printf '%s\n' 'SpeakSure package copied and verified on the card. Eject it, boot the Pi, then run:'
printf '%s\n' 'bash /boot/firmware/finish_speaksure_on_pi.sh'
