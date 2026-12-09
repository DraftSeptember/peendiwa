#!/bin/sh
# A3 shots: sh scripts/a3Shots.sh <tag> [WxH]   tag = before|after; dev server port via G7URL (default 5290)
TAG=${1:-after}; SZ=${2:-1920x1080}; D=docs/cards/shots-a3; SP=${G7TMP:-/tmp}; mkdir -p $D
export G7URL=${G7URL:-http://localhost:5290/?debug} G7TIMEOUT=240
for Z in coast camp woods crags azure wallbase; do
  cat > "$SP/a3_$Z.js" <<JS
document.getElementById('ui') && (document.getElementById('ui').style.display = 'none');
g.goto('$Z'); g.step(3); g.draw(); await new Promise(r => setTimeout(r, 500)); g.step(2); g.draw();
return { zone: g.here, calls: g.stats.calls, tris: g.stats.tris };
JS
  node scripts/g7Shot.mjs $SZ $D/$TAG-$Z-$SZ.png "$SP/a3_$Z.js"
done
# climb views in woods: stand at each boulder's marker looking at it
for B in easy mid hard; do
  cat > "$SP/a3_$B.js" <<JS
document.getElementById('ui') && (document.getElementById('ui').style.display = 'none');
g.goto('woods'); const b = g.spots.find(s => s.id === '$B'); const m = b.marker;
g.teleport(m.x, m.z + 0.8, Math.PI); g.step(3); g.draw(); await new Promise(r => setTimeout(r, 500)); g.step(2); g.draw();
return { zone: g.here, b: '$B', calls: g.stats.calls, tris: g.stats.tris };
JS
  node scripts/g7Shot.mjs $SZ $D/$TAG-woods-$B-$SZ.png "$SP/a3_$B.js"
done
