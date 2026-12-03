#!/bin/sh
# G13b: reveal sheet. usage: sh scripts/g13bSheet.sh <out.png> <hub|drip> [WxH]   (dev server on 5216)
SP=${G7TMP:-/tmp}
{ echo "const ROCK='$2';"; cat scripts/g13bSheet.js; } > "$SP/g13b_sheet_$2.js"
G7URL=http://localhost:5216/?debug G7TIMEOUT=120 node scripts/g7Shot.mjs ${3:-1180x820} "$1" "$SP/g13b_sheet_$2.js"
