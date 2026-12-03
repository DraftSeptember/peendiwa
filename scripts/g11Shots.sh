#!/bin/sh
# G11: climb-distance screenshots. usage: sh scripts/g11Shots.sh <prefix> <WxH> id...   (dev server port 5203, files go to docs/cards/shots-g11/<prefix>-<id>[-390x844].png)
P=$1; SZ=$2; shift 2; SP=${G7TMP:-/tmp}
S=""; [ "$SZ" = "390x844" ] && S="-390x844"
for ID in "$@"; do
  cat > "$SP/g11_$ID.js" <<JS
const ID="$ID", c=g.climb;
if(c.phase!=='idle'){c.S.phase='exit';c.S.t=1;g.step(30);}
const sec=/^(easy|mid|hard)\$/.test(ID)?'hub':ID.split('-')[0];
if(g.place.id!==sec){g.goTo(sec);g.step(60);await new Promise(r=>setTimeout(r,400));}
const b=g.active.find(q=>q.id===ID); g.teleport(b.marker.x,b.marker.z,Math.atan2(-b.front.x,-b.front.z)); g.step(30); g.modes.enterClimb(ID);
for(let i=0;i<240&&c.phase!=='climb';i++)g.step(1); g.step(50); return c.phase;
JS
  G7URL=http://localhost:5205/?debug G7TIMEOUT=200 node scripts/g7Shot.mjs $SZ docs/cards/shots-g11/$P-$ID$S.png "$SP/g11_$ID.js"
done
