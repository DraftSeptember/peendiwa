#!/bin/sh
# G7 item 6: run the overlap measurement for easy, mid, hard and one problem per sector at both sizes. usage: sh scripts/g7OverlapAll.sh outfile
# needs the dev server on 5195. Each run is a fresh browser (fresh save, so the first-climb hints show).
OUT=${1:-overlap.txt}; : > "$OUT"
SP=${G7TMP:-/tmp}
for size in 1180x820 390x844; do
  for id in easy mid hard garden-1 shell-1 drip-1; do
    printf 'const ID="%s";\nawait import("/scripts/g7Overlap.js");\nreturn await __g7.run(ID);\n' "$id" > "$SP/ov_$id.js"
    echo "== $size $id" >> "$OUT"
    timeout 300 node scripts/g7Shot.mjs $size - "$SP/ov_$id.js" >> "$OUT" 2>&1
  done
done
echo done >> "$OUT"
