#!/bin/sh
# A3 seam check: stand 1 m inside a zone's edge looking outward, 4 directions. sh scripts/a3Seam.sh <zone> [WxH]  -> $G7TMP/seam-<zone>-<dir>.png
Z=${1:-coast}; SZ=${2:-1180x820}; SP=${G7TMP:-/tmp}
export G7URL=${G7URL:-http://localhost:5290/?debug} G7TIMEOUT=240
for DIR in n e s w; do
  cat > "$SP/seam_$Z$DIR.js" <<JS
document.getElementById('ui') && (document.getElementById('ui').style.display = 'none');
g.goto('$Z'); const z = g.zones.get('$Z').z, r = z.rect, c = z.center, m = 1;
const P = { n: [c[0], r[1] + m, Math.PI], e: [r[2] - m, c[1], Math.PI / 2], s: [c[0], r[3] - m, 0], w: [r[0] + m, c[1], -Math.PI / 2] }['$DIR'];
g.teleport(P[0], P[1], P[2]); g.cam.st.yaw = P[2]; g.step(3); g.draw(); await new Promise(r => setTimeout(r, 400)); g.step(2); g.draw();
return { zone: g.here, calls: g.stats.calls, tris: g.stats.tris };
JS
  node scripts/g7Shot.mjs $SZ $SP/seam-$Z-$DIR.png "$SP/seam_$Z$DIR.js"
done
