#!/bin/sh
# G13b: climb-distance shots with a fresh save, after 1 and after 3 attempts (driver at average). usage: sh scripts/g13bShots.sh <WxH> id...   (dev server on 5216)
SZ=$1; shift; SP=${G7TMP:-/tmp}; S=""; [ "$SZ" = "390x844" ] && S="-390x844"
for ID in "$@"; do for N in 0 1 3; do
  cat > "$SP/g13b_shot.js" <<JS
const c=g.climb, off=()=>{ if(c.phase!=='idle'){c.S.phase='exit';c.S.t=1;g.step(30);} g.step(300); g.journal.hideSent(); g.step(5); };
__g13.fresh(); c.walls['$ID'].learn(true);
for(let a=0;a<$N;a++){ await __climbChecks.enter('$ID'); await __climbDriver.run('$ID',{preset:'average'}); off(); }
c.walls['$ID'].learn(true); await __climbChecks.enter('$ID'); g.step(150); await new Promise(r=>setTimeout(r,300));
return {tiers:c.tiers.join(''), reveal:c.walls['$ID'].holds.map(h=>h.rv).join(' ')};
JS
  echo "== $ID after $N $SZ"; G7URL=http://localhost:5216/?debug G7TIMEOUT=300 node scripts/g7Shot.mjs $SZ docs/cards/shots-g13b/$ID-after$N$S.png "$SP/g13b_shot.js"
done; done
