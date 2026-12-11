#!/bin/sh
# O1 seam pairs: sh scripts/o1/shots.sh <before|after>  (dev server at $G7URL) -> docs/cards/shots-o1/<tag>-<seam>.png
TAG=${1:-after}; SP=${G7TMP:-.cache}; mkdir -p "$SP"
export G7URL=${G7URL:-http://localhost:5311/?debug} G7TIMEOUT=240
shot() { printf 'window.__o1 = %s;\n' "$2" > "$SP/o1_$1.js"; cat scripts/o1/shot.js >> "$SP/o1_$1.js"; node scripts/g7Shot.mjs 1180x820 docs/cards/shots-o1/$TAG-$1.png "$SP/o1_$1.js"; }
shot coast-camp  '{ "zone": "coast", "x": -64, "z": 173, "tx": -12, "tz": 178 }'
shot woods-hill  '{ "zone": "woods", "x": 63, "z": 6, "tx": 50, "tz": -40 }'
shot home-woods  '{ "zone": "home", "x": -2, "z": 193, "tx": 20, "tz": 120 }'
shot camp-woods  '{ "zone": "camp", "x": 16, "z": 146, "tx": 33, "tz": 98 }'
