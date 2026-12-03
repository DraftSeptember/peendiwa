// G11 item 3: chalk luminance at climb distance. Body for g7Shot.mjs (?debug), `const ID='mid'` put in front by g11Lum.sh.
// Per hold: mean display luminance (0..1, 0.2126 R + 0.7152 G + 0.0722 B of the sRGB pixel) of the chalk core (centre 70% of the chalk patch's projected extent, vertices with ch >= 0.95) and of the rock around it
// (ring 2.0x..2.8x of the same ellipse), with the climber hidden, with the in-reach lift off (A) and on (B). ratioA = chalk/rock around (out of reach), lift = B/A - 1.
const c = g.climb;
if (c.phase !== 'idle') { c.S.phase = 'exit'; c.S.t = 1; g.step(30); }
const sec = /^(easy|mid|hard)$/.test(ID) ? 'hub' : ID.split('-')[0];
if (g.place.id !== sec) { g.goTo(sec); g.step(60); await new Promise(r => setTimeout(r, 400)); }
const b = g.active.find(q => q.id === ID); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); g.step(30); g.modes.enterClimb(ID);
for (let i = 0; i < 240 && c.phase !== 'climb'; i++) g.step(1);
g.step(40);
const w = c.S.wall, cv = g.renderer.domElement, k = cv.width / innerWidth, cx2 = document.createElement('canvas'); cx2.width = cv.width; cx2.height = cv.height; const x2 = cx2.getContext('2d', { willReadFrequently: true });
const pa = w.holdMesh.geometry.attributes.position, ca = w.holdMesh.geometry.attributes.ch, V = new g.THREE.Vector3(), S = new g.THREE.Vector2();
await import('/scripts/climbShots.js'); g.rig.mesh.visible = false;
const all = new Set(w.holds.map(h => h.i));
const lum = (d, i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
const out = [];
for (const h of w.holds) {
  __shots.hold(ID, h.i, g.camera.aspect < 1 ? 2.9 : 2.4, 0);   // camera at climb distance, looking at this hold
  const xs = [], ys = [], end = h.cr[1] - (h.i < 2 ? 12 : 0);
  for (let v = h.cr[0]; v < end; v++) if (ca.array[v] >= 0.95) { V.fromBufferAttribute(pa, v); g.worldToScreen(V, g.camera, S); xs.push(S.x * k); ys.push(S.y * k); }
  if (xs.length < 3) { out.push({ i: h.i, type: h.type, err: 'no chalk' }); continue; }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ax = Math.max(2, (x1 - x0) / 2), ay = Math.max(2, (y1 - y0) / 2);
  const rec = { mc: new Set(), mr: new Set(), i: h.i, type: h.type, start: h.i < 2, px: [Math.round(ax * 2), Math.round(ay * 2)] };
  for (const [name, set] of [['A', null], ['B', all]]) {
    w.reach(set, 10); g.draw(); x2.drawImage(cv, 0, 0);
    const R = 3.2, X0 = Math.max(0, Math.floor(mx - ax * R)), Y0 = Math.max(0, Math.floor(my - ay * R)), X1 = Math.min(cv.width - 1, Math.ceil(mx + ax * R)), Y1 = Math.min(cv.height - 1, Math.ceil(my + ay * R));
    const d = x2.getImageData(X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1).data, W2 = X1 - X0 + 1; let sc = 0, nc = 0, sr = 0, nr = 0;
    // the pixel set is fixed in state A (ink outline pixels, luminance < 0.35, are left out) and read again in state B
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const e = Math.hypot((x - mx) / ax, (y - my) / ay), q = ((y - Y0) * W2 + (x - X0)) * 4, l = lum(d, q), key = x + ',' + y;
      if (name === 'A' && l >= 0.35) { if (h.type === 'pocket' ? (e >= 0.65 && e <= 0.95) : e <= 0.7) rec.mc.add(key); else if (e >= 2.0 && e <= 2.8 && !rec.mc.has(key)) rec.mr.add(key); }
      if (rec.mc.has(key)) { sc += l; nc++; } else if (rec.mr.has(key)) { sr += l; nr++; } }
    rec[name] = { chalk: +(sc / nc).toFixed(3), rock: +(sr / nr).toFixed(3) };
  }
  rec.ratioA = +(rec.A.chalk / rec.A.rock).toFixed(3); rec.ratioB = +(rec.B.chalk / rec.B.rock).toFixed(3); rec.lift = +(rec.B.chalk / rec.A.chalk - 1).toFixed(3);
  delete rec.mc; delete rec.mr; out.push(rec);
}
w.reach(null, 10); g.rig.mesh.visible = true; __shots.off();
const ok = out.filter(r => !r.err), mn = f => Math.min(...ok.map(f)), mxv = f => Math.max(...ok.map(f));
return { id: ID, n: ok.length, ratioA: [mn(r => r.ratioA), mxv(r => r.ratioA)], ratioB: [mn(r => r.ratioB), mxv(r => r.ratioB)], lift: [mn(r => r.lift), mxv(r => r.lift)], holds: out };
