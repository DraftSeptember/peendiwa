// VL1 browser body (scripts/vl1Checks.mjs hands it to g7Shot.mjs: headless Edge, ?debug, FREEZE=1). Has `g = __game`; returns one JSON object.
// budget   every zone at its spawn in 8 directions (nature, vines, scatter in): most draw calls and triangles (shadows included) - the same loop as v2Browser.js
// floors   the Crags' rock: no big face that looks down and hangs over the ground within 3 m of it (the green slab under the front cliff was the floor of a cliff's buried foot, seen where the hill falls away)
// vines    the strands sway in the wind: the sway is read from the same formula as the shader (world/wind.js windOff, the clamp and the wall's normal as in vines.js) over 2 s of the game's own wind; the pixels
//          round a strand's tip change between two moments of the wind, the pixels round its top do not
const step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms)), D = (await import('/src/data/island.json')).default, THREE = g.THREE;
const R = { size: [innerWidth, innerHeight] };
try { await g.loadNature(); } catch (e) { R.natureError = String(e); }
for (const z of ['crags', 'camp', 'woods', 'coast', 'home', 'wallbase', 'azure']) { g.goto(z); step(20); }
for (let i = 0; i < 400 && !(g.nature?.vines?.done); i++) { step(4); if (i % 10 === 0) await sleep(20); }
R.vinesDone = !!g.nature?.vines?.done;
R.zones = {};
for (const z of ['coast', 'camp', 'home', 'woods', 'crags', 'azure', 'wallbase']) {
  g.goto(z); step(30); let calls = 0, tris = 0; const sp = D.zones.find(q => q.id === z).spawn.pos;
  for (let i = 0; i < 8; i++) { g.teleport(sp[0], sp[1], i * Math.PI / 4); g.cam.st.yaw = i * Math.PI / 4; g.cam.st.pitch = 0.1; step(8); g.draw(); calls = Math.max(calls, g.stats.calls); tris = Math.max(tris, g.stats.tris); }
  R.zones[z] = { calls, tris };
}
// ---- floors
g.goto('crags'); step(30); g.flushExtras(true); g.zones.get('crags').group.updateMatrixWorld(true);
{
  const gh = (x, z) => g.groundHeight(x, z), V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), N = new THREE.Vector3(), Pq = new THREE.Vector3(); let cliffs = 0, tris = 0, hung = 0, big = 0; const worst = [];
  g.zones.get('crags').group.traverse(o => {
    if (!o.isMesh || !/^cliffs-(?!.*far)/.test(o.name)) return; cliffs++;
    const a = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : a.count;
    for (let t = 0; t + 2 < n; t += 3) {
      for (let k = 0; k < 3; k++) V[k].fromBufferAttribute(a, ix ? ix.getX(t + k) : t + k).applyMatrix4(o.matrixWorld); tris++;
      N.copy(e1.subVectors(V[1], V[0]).cross(e2.subVectors(V[2], V[0]))); const area = N.length() / 2; N.normalize(); if (N.y > -0.7 || area < 1.5) continue; big++;
      let any = false, lo = 1e9; for (let u = 0; u <= 8 && !any; u++) for (let v = 0; u + v <= 8; v++) {   // samples across the face: is any of it over the ground (0.1 - 2.8 m: a roof's underside is 3.2 m up or more)
        const q = Pq.set(0, 0, 0).addScaledVector(V[0], (8 - u - v) / 8).addScaledVector(V[1], u / 8).addScaledVector(V[2], v / 8), h = q.y - gh(q.x, q.z); lo = Math.min(lo, Math.abs(h - 1.4));
        if (h > 0.1 && h < 2.8) { any = true; break; }
      }
      if (any) { hung++; if (worst.length < 14) worst.push([+V[0].x.toFixed(1), +V[0].y.toFixed(1), +V[0].z.toFixed(1), +area.toFixed(1)]); }
    }
  });
  R.floors = { cliffs, tris, bigDown: big, hung, worst };
}
// ---- vines
{
  const W = g.life.WIND, vm = g.zones.get('crags').group.getObjectByName('vines-crags'), a = vm.geometry.attributes, pos = a.position, nor = a.normal, sw = a.aSw, n = pos.count;
  R.vine = { verts: n, hasSw: !!sw };
  if (sw) {
    const K = { sway: 0.1, swayAmp: 0.075 }, off = (x, z, k, nx, nz) => {   // wind.js windOff + the clamp and the wall's normal of vines.js, in JS
      const d = W.d.value, gF = W.front.value, ph = W.t.value * 1.5 + (x * d.x + z * d.y) * 0.42, s = 0.5 + 0.5 * Math.sin(ph) + 0.25 * Math.sin(ph * 2.3 + x * 0.3), cr = Math.sin(ph * 1.7 + z * 0.5) * 0.3;
      const gg = x * gF.x + z * gF.y - gF.z, gk = gF.w * Math.exp(-gg * gg * 0.03);
      let ox = (d.x * s - d.y * cr) * W.g.value * k + gF.x * gk * 1.6 * k, oz = (d.y * s + d.x * cr) * W.g.value * k + gF.y * gk * 1.6 * k;
      const dn = ox * nx + oz * nz; if (dn < 0) { ox -= nx * dn; oz -= nz * dn; }
      const l = Math.hypot(ox, oz), c = Math.min(1, K.sway / Math.max(l, 1e-4)); return [ox * c, oz * c];
    };
    const idx = []; let tipN = 0, topN = 0; for (let i = 0; i < n; i++) { if (sw.getX(i) >= 0.9) { idx.push(i); tipN++; } else if (sw.getX(i) === 0 && i % 7 === 0) { idx.push(i); topN++; } }
    const t0 = W.t.value, rng = new Map(), maxAbs = { tip: 0, top: 0 }, base = new Map(); let t1 = t0, moved = false;
    for (let s = 0; s <= 20; s++) {
      for (const i of idx) {
        const k = sw.getX(i), [ox, oz] = off(pos.getX(i), pos.getZ(i), k * k * K.swayAmp, nor.getX(i), nor.getZ(i)), tip = k >= 0.9;
        maxAbs[tip ? 'tip' : 'top'] = Math.max(maxAbs[tip ? 'tip' : 'top'], Math.hypot(ox, oz));
        const r = rng.get(i) || rng.set(i, { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }).get(i); r.x0 = Math.min(r.x0, ox); r.x1 = Math.max(r.x1, ox); r.z0 = Math.min(r.z0, oz); r.z1 = Math.max(r.z1, oz);
      }
      step(6); t1 = W.t.value;   // 0.1 s of the game's own wind
    }
    moved = t1 > t0 + 1.9; let tipMove = 0, topMove = 0; for (const [i, r] of rng) { const m = Math.hypot(r.x1 - r.x0, r.z1 - r.z0), k = sw.getX(i); if (k >= 0.9) tipMove = Math.max(tipMove, m); else topMove = Math.max(topMove, m); }
    R.vine = { ...R.vine, tipN, topN, windMoved: +(t1 - t0).toFixed(2), tipMaxOffset: +maxAbs.tip.toFixed(4), tipMove: +tipMove.toFixed(4), topMaxOffset: +maxAbs.top.toFixed(5), topMove: +topMove.toFixed(5), windAdvanced: moved };
    // the pixels: the camera level with a strand (as scripts/vl1Shots.js vineseq), two moments of the wind; a box round a tip and one round the strand's top
    const VP = { p: { x: -187.3, y: 41.5, z: 40.5 }, w: { x: -0.873, z: 0.488 } }, hx = VP.p.x + VP.w.x * 6, hz = VP.p.z + VP.w.z * 6, cv = g.renderer.domElement, P = new THREE.Vector2(), Vv = new THREE.Vector3();
    const T = g.zones.get('crags').trees?.group; if (T) T.visible = false;
    g.teleport(hx, hz, Math.atan2(-VP.w.x, -VP.w.z)); step(30); g.camera.position.set(hx, VP.p.y - 2.5, hz); g.camera.lookAt(VP.p.x, VP.p.y - 3, VP.p.z); g.camera.updateMatrixWorld();
    const take = t => { W.t.value = t; g.draw(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
    // the tips on the screen: the lowest vertex of a strand is aSw = 1; take those inside the picture within 14 m of the camera, the ones with the top of the strand too (the vertex 3 m or more above is the top region)
    const tips = []; for (let i = 0; i < n; i++) { if (sw.getX(i) < 0.97) continue; Vv.set(pos.getX(i), pos.getY(i), pos.getZ(i)); if (Vv.distanceTo(g.camera.position) > 14) continue; g.worldToScreen(Vv, g.camera, P); if (P.x > 80 && P.x < innerWidth - 80 && P.y > 80 && P.y < innerHeight - 80) tips.push([P.x * cv.width / innerWidth, P.y * cv.height / innerHeight]); }
    const tops = []; for (let i = 0; i < n; i += 5) { if (sw.getX(i) !== 0) continue; Vv.set(pos.getX(i), pos.getY(i), pos.getZ(i)); if (Vv.distanceTo(g.camera.position) > 14) continue; g.worldToScreen(Vv, g.camera, P); if (P.x > 80 && P.x < innerWidth - 80 && P.y > 80 && P.y < innerHeight - 80) tops.push([P.x * cv.width / innerWidth, P.y * cv.height / innerHeight]); }
    const A = take(0), B = take(1.3), box = (pts, w) => { let d = 0; for (const [px, py] of pts) for (let y = Math.round(py - w); y < Math.round(py + w); y++) for (let x = Math.round(px - w); x < Math.round(px + w); x++) { const i = (y * A.width + x) * 4; if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) d++; } return d; };
    R.vine = { ...R.vine, tipsOnScreen: tips.length, topsOnScreen: tops.length, tipPixels: box(tips, 14), topPixels: box(tops, 3) };
  }
}
return R;
