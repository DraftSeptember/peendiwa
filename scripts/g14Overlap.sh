#!/bin/sh
# G14 overlap: hint, gauges (with the technique word), name chip and Feet pebble vs holds in reach, while the driver climbs and works the feet. usage: G7URL=... sh scripts/g14Overlap.sh outfile size id...
OUT=$1; SZ=$2; shift 2; SP=${G7TMP:-/tmp}
for id in "$@"; do
  printf 'const ID="%s";\nawait import("/scripts/g7Overlap.js");\nif (ID.endsWith("!")) { const id=ID.slice(0,-1); await __climbChecks.enter(id); __g13.dial(id,3); }\nconst id=ID.replace("!","");\nconst log={tries:0,placed:0,tech:{},hipsIn:0,words:[]};\nconst r=await __g7.run(id,{before:__g14.footBefore(log)}); return {id:ID,size:r.size,samples:r.samples,wordShown:r.wordShown,done:r.done,overlaps:r.overlaps,worst:r.worst,first:r.first,foot:[log.tries,log.placed]};\n' "$id" > "$SP/ov14_$$.js"
  echo "== $SZ $id" >> "$OUT"; timeout 280 node scripts/g7Shot.mjs $SZ - "$SP/ov14_$$.js" >> "$OUT" 2>&1
done
