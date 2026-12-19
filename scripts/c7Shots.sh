#!/bin/sh
# C7 shots: sh scripts/c7Shots.sh <tag> <WxH> [cases] [ovr-json]   tag = before|after|try; cases default = all; dev server via G7URL (default http://localhost:5188/?debug)
# ovr-json sets config paths first (see c7Shots.js), e.g. '{"cam.fov":104,"lens.k":0.55}'. Output: docs/cards/shots-c7/<tag>-<case>-<WxH>.png + the hero's size / place on screen (JSON line).
TAG=${1:-after}; SZ=${2:-1180x820}; CASES=${3:-"coast plaza woods crags-climb monolith-pitch dws belay boat"}; OVR=${4:-{\}}
D=docs/cards/shots-c7; SP=${G7TMP:-${TMPDIR:-/tmp}}; mkdir -p $D
export G7URL=${G7URL:-http://localhost:5188/?debug} G7TIMEOUT=300 FREEZE=1
for S in $CASES; do
  { echo "const SHOT = '$S'; const OVR = $OVR;"; cat scripts/c7Shots.js; } > "$SP/c7_$S.js"
  node scripts/g7Shot.mjs $SZ $D/$TAG-$S-$SZ.png "$SP/c7_$S.js"
done
