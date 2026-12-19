#!/usr/bin/env bash
set -euo pipefail
exec "$(dirname -- "$0")/raspberry-pi/scripts/stage_speaksure_card.sh" "$@"
