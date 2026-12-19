#!/bin/sh
# C7 follow-up: a fall from ~14 m on a DWS line, frame by frame. sh scripts/c7Falls.sh <tag> <WxH> [route] [height] [shotframe|-]
#   tag = before|after (the picture name); G7URL = the dev server of the tree to measure (default http://localhost:5188/?debug). shotframe '-' = the series only (no picture).
TAG=${1:-after}; SZ=${2:-1920x1080}; RT=${3:-d7}; HT=${4:-14}; SF=${5:--}; D=docs/cards/shots-c7; SP=${G7TMP:-${TMPDIR:-/tmp}}; mkdir -p $D
export G7URL=${G7URL:-http://localhost:5188/?debug} G7TIMEOUT=300 FREEZE=1
if [ "$SF" = "-" ]; then SFV=null; OUT=-; else SFV=$SF; OUT=$D/$TAG-fall-$RT-14m-f$SF-$SZ.png; fi
{ echo "const ROUTE = '$RT', HEIGHT = $HT, SHOTF = $SFV;"; cat scripts/c7Falls.js; } > "$SP/c7f_$TAG.js"
node scripts/g7Shot.mjs $SZ $OUT "$SP/c7f_$TAG.js"
