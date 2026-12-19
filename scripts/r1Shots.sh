#!/bin/sh
# R1 shots: sh scripts/r1Shots.sh <tag> <WxH> [cases]   tag = before|after; cases default = all; dev server via G7URL (default http://localhost:5201/?debug; for `before` add &pillars to it, the old round pillars)
# Output: docs/cards/shots-r1/<tag>-<case>-<WxH>.png
TAG=${1:-after}; SZ=${2:-1180x820}; CASES=${3:-"spawn foot c1 c3 c5 wide"}; OVR=${4:-{\}}
D=docs/cards/shots-r1; SP=${G7TMP:-${TMPDIR:-/tmp}}; mkdir -p $D
export G7URL=${G7URL:-http://localhost:5201/?debug} G7TIMEOUT=300 FREEZE=1
[ "$TAG" = before ] && case "$G7URL" in *pillars*) ;; *) G7URL="$G7URL&pillars"; export G7URL;; esac
for S in $CASES; do
  { echo "const SHOT = '$S'; const OVR = $OVR;"; cat scripts/r1Shots.js; } > "$SP/r1_$S.js"
  node scripts/g7Shot.mjs $SZ $D/$TAG-$S-$SZ.png "$SP/r1_$S.js"
done
