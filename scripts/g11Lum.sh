#!/bin/sh
# G11 item 3: sh scripts/g11Lum.sh <out.txt> <WxH> id...   (luminance table per hold, dev server 5203)
OUT=$1; SZ=$2; shift 2; SP=${G7TMP:-/tmp}; : > "$OUT"
for ID in "$@"; do
  { echo "const ID='$ID';"; cat scripts/g11Lum.js; } > "$SP/g11_lum_$ID.js"
  echo "== $SZ $ID" >> "$OUT"
  G7URL=http://localhost:5203/?debug G7TIMEOUT=200 node scripts/g7Shot.mjs $SZ - "$SP/g11_lum_$ID.js" >> "$OUT" 2>&1
done
