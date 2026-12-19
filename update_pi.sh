#!/usr/bin/env bash
set -euo pipefail
exec "$(dirname -- "$0")/raspberry-pi/scripts/update_pi.sh" "$@"
