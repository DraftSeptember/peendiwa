#!/bin/sh
# C7 follow-up: the share of the picture that is water at 25 / 50 / 90 % of a DWS line (d1Browser.js `camera` part). sh scripts/c7Water.sh <WxH> [route ids, comma list]
SZ=${1:-1180x820}; IDS=${2:-d5}; SP=${G7TMP:-${TMPDIR:-/tmp}}
export G7URL=${G7URL:-http://localhost:5188/?debug} G7TIMEOUT=300 FREEZE=1
IDJ=$(echo "$IDS" | sed "s/\([a-z0-9]*\)/'\1'/g")
{ echo "const PART = 'camera', IDS = [$IDJ];"; cat scripts/d1Browser.js; } > "$SP/c7w.js"
node scripts/g7Shot.mjs $SZ - "$SP/c7w.js"
