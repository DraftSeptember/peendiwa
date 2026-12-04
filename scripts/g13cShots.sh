#!/bin/sh
# G13c screenshots (dev server on 5222, from the repo root). usage: sh scripts/g13cShots.sh climb|sheet|topo
# climb: easy/mid/hard at climb distance at stage 0, after 1 attempt (dropped at move 6), after the first top-out, after 3 top-outs. sheet: stage 0 faces close up (cream, violet). topo: journal EN/TH at start, after 1 and 3 top-outs.
SP=${G7TMP:-/tmp}; D=docs/cards/shots-g13c; export G7URL=http://localhost:5222/?debug G7TIMEOUT=500
OFF="const c=g.climb, off=()=>{ if(c.phase!=='idle'){c.S.phase='exit';c.S.t=1;g.step(30);} g.step(300); g.journal.hideSent(); g.step(5); };"
# history: n = 0 nothing; 1 = one attempt dropped at move 6; 2 = that, then attempts until the first top-out; 3 = until three top-outs
hist() { cat <<JS
$OFF
const go=async o=>{ off(); await __climbChecks.enter(ID); const r=await __climbDriver.run(ID,{preset:'average',...o}); if(o.stop&&c.phase==='climb'){document.getElementById('climbback').click(); g.step(300);} off(); return r.done?1:0; };
let tops=0, tries=0; if(N>=1){ await go({stop:6}); tries++; } const want=N===3?3:N===2?1:0; while(tops<want&&tries<12){ tops+=await go({}); tries++; }
JS
}
climb() { # id n size
  S=""; [ "$3" = "390x844" ] && S="-390x844"; T=$(echo "stage0 try1 top1 top3" | cut -d' ' -f$(($2+1)))
  { echo "const ID='$1', N=$2;"; echo "__g13.fresh(); g.climb.walls[ID].learn(true);"; hist; echo "c.walls[ID].learn(true); await __climbChecks.enter(ID); g.step(150); await new Promise(r=>setTimeout(r,300)); return {tries, tops, stages:c.tiers.join('')};"; } > "$SP/g13c_shot.js"
  echo "== $1 $T $3"; node scripts/g7Shot.mjs $3 $D/$1-$T$S.png "$SP/g13c_shot.js"
}
face() { # id place name stage
  cat > "$SP/g13c_face.js" <<JS
__g13.fresh(); if('$2'!=='hub'){ g.goTo('$2'); g.step(60); } const w=g.climb.walls['$1']; if($4) __g13.dial('$1',$4); w.learn(true);
const b=g.active.find(q=>q.id==='$1'); g.teleport(b.marker.x,b.marker.z,Math.atan2(-b.front.x,-b.front.z)); g.step(30); g.inspect.enter('$1'); Object.assign(g.inspect.S,{dist:2.3,y:2.4}); g.step(120); document.getElementById('ui').style.display='none'; g.step(2); await new Promise(r=>setTimeout(r,300));
return {grade:b.grade, old:w.holds.filter(h=>h.old).map(h=>h.i), decoys:w.decoys.length};
JS
  echo "== $3"; node scripts/g7Shot.mjs 1180x820 $D/$3.png "$SP/g13c_face.js"
}
topo() { # n lang
  T=$(echo "start x top1 top3" | cut -d' ' -f$(($1+1)))
  { echo "const ID='easy', N=$1;"; echo "__g13.fresh({lang:'$2'});"; hist; echo "off(); g.journal.show(); document.querySelector('[data-k=\"p-hub\"]').dispatchEvent(new MouseEvent('click',{bubbles:true})); await new Promise(r=>setTimeout(r,500)); return {tries, tops, dom:__g13c.openTopo('easy'), save:JSON.parse(localStorage.getItem('peendiwa.v1')).beta};"; } > "$SP/g13c_topo.js"
  echo "== topo $T $2"; node scripts/g7Shot.mjs 1180x820 $D/topo-$T-$2.png "$SP/g13c_topo.js"
}
case "$1" in
  climb) for ID in easy mid hard; do for N in 0 1 2 3; do climb $ID $N 1180x820; done; done; climb mid 2 390x844 ;;
  sheet) face easy hub sheet-cream-stage0 0; face hard hub sheet-cream-hard-stage0 0; face drip-1 drip sheet-violet-stage0 0; face drip-2 drip sheet-violet2-stage0 0; face easy hub sheet-cream-stage3 3 ;;
  topo) for L in en th; do for N in 0 2 3; do topo $N $L; done; done ;;
esac
