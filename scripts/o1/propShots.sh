#!/bin/sh
# O1 props close up: sh scripts/o1/propShots.sh <before|after>  (dev server at $G7URL) -> docs/cards/shots-o1/<tag>-prop-<name>.png
TAG=${1:-after}; SP=${G7TMP:-.cache}; mkdir -p "$SP"
export G7URL=${G7URL:-http://localhost:5311/?debug} G7TIMEOUT=240
shot() { printf 'window.__o1 = %s;\n' "$2" > "$SP/o1p_$1.js"; cat scripts/o1/shot.js >> "$SP/o1p_$1.js"; node scripts/g7Shot.mjs 1180x820 docs/cards/shots-o1/$TAG-prop-$1.png "$SP/o1p_$1.js"; }
shot camp-tents  '{ "zone": "camp", "x": 13, "z": 165, "tx": 8, "tz": 159 }'
shot crags-camp  '{ "zone": "crags", "x": -147, "z": 8, "tx": -155, "tz": -1 }'
shot crags-deck  '{ "zone": "crags", "x": -84, "z": 30, "tx": -91, "tz": 23 }'
shot woods-cabin '{ "zone": "woods", "x": 61, "z": 52, "tx": 70, "tz": 61 }'
shot woods-pads  '{ "zone": "woods", "x": 19, "z": 45, "tx": 25, "tz": 39 }'
shot coast-shack '{ "zone": "coast", "x": -99, "z": 162, "tx": -91, "tz": 154 }'
