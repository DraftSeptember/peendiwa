#!/bin/sh
# G11: six-type sheet. usage: sh scripts/g11Sheet.sh <out.png> <hub|garden|shell|drip> [WxH]
SP=${G7TMP:-/tmp}
{ echo "const ROCK='$2';"; cat scripts/g11Sheet.js; } > "$SP/g11_sheet_$2.js"
G7URL=http://localhost:5203/?debug G7TIMEOUT=120 node scripts/g7Shot.mjs ${3:-1180x820} "$1" "$SP/g11_sheet_$2.js"
