#!/bin/sh
# G-I2 browser part (dev server on 5188, from the repo root): sh scripts/gi2Shots.sh [WxH]
# For each land zone: stand at its spawn in the ?debug island view, measure the backdrop (calls, Monolith top on screen / blocked / px), screenshot.
SZ=${1:-1920x1080}; SP=${G7TMP:-/tmp}; D=docs/cards/shots-gi2; mkdir -p $D
export G7URL=${G7URL:-http://localhost:5188/?debug} G7TIMEOUT=240
for Z in ${ZONES:-coast camp woods crags azure wallbase}; do
  cat > "$SP/gi2_$Z.js" <<JS
for (let i = 0; i < 100 && !g.island; i++) await new Promise(r => setTimeout(r, 100));
document.getElementById('ui').style.display = 'none';
g.island.view('$Z'); await new Promise(r => setTimeout(r, 600));
return g.island.measure();
JS
  OUT=$D/$Z-$SZ.png; [ "$SZ" = "1920x1080" ] || OUT=-
  node scripts/g7Shot.mjs $SZ $OUT "$SP/gi2_$Z.js"
done
