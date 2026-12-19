#!/usr/bin/env bash
set -euo pipefail
exec "$(dirname -- "$0")/raspberry-pi/scripts/finish_speaksure_on_pi.sh" "$@"
