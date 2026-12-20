// VL1 shots (docs/cards/shots-vl1/): scripts/vl1Shots.mjs runs this body once per shot through g7Shot.mjs (FREEZE=1), with `const SHOT = '<scene>';` in front.
// Scenes: cragswide (as the V2 shot), foot:<cliff id>:<angle deg from the cliff's front>:<distance out from the foot, m>:<height of the eye, m> (the foot of one Crags cliff from 1.6 m up,
// looking at the base), vineseq (the V2 vine strand at three moments of the wind: crops round the strand)
const step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms)), D = (await import('/src/data/island.json')).default;
const look = (x, y, z, tx, ty, tz) => { g.camera.position.set(x, y, z); g.camera.lookAt(tx, ty, tz); g.camera.updateMatrixWorld(); };
const gh = (x, z) => g.groundHeight(x, z), out = { shot: SHOT };
try { await g.loadNature(); } catch (e) { out.natureError = String(e); }
g.goto('crags'); step(30); g.flushExtras(true);
for (let i = 0; i < 300 && g.nature?.vines && !g.nature.vines.done; i++) { step(4); if (i % 10 === 0) await sleep(20); }
step(10);
const VP = { p: { x: -187.3, y: 41.5, z: 40.5 }, w: { x: -0.873, z: 0.488 } };
const stand = (d, h, ty) => { const T = g.zones.get('crags').trees?.group; if (T) T.visible = false;
  const hx = VP.p.x + VP.w.x * d, hz = VP.p.z + VP.w.z * d; g.teleport(hx, hz, Math.atan2(-VP.w.x, -VP.w.z)); step(30); look(hx, gh(hx, hz) + h, hz, VP.p.x, VP.p.y + ty, VP.p.z); g.draw(); };
if (SHOT === 'cragswide') stand(13, 1.7, -7);
else if (SHOT.startsWith('foot:')) {
  const [, id, ang, dist, eye] = SHOT.split(':'), c = D.cliffs.find(q => q.id === id), R = c.w / 2, yaw = c.yaw * Math.PI / 180 + Number(ang) * Math.PI / 180;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), tx = c.pos[0] + fx * 0.92 * R, tz = c.pos[1] + fz * 0.92 * R, hx = tx + fx * Number(dist), hz = tz + fz * Number(dist);
  const T = g.zones.get('crags').trees?.group; if (T) T.visible = false;
  g.teleport(hx, hz, Math.atan2(-fx, -fz)); step(30); look(hx, gh(hx, hz) + Number(eye), hz, tx, gh(tx, tz) + 0.2, tz); g.draw(); out.at = [+hx.toFixed(1), +hz.toFixed(1)];
} else if (SHOT === 'vineseq') {   // three frames of the V2 strand at 0, 1.3 and 2.6 s of the wind: crops (PNG data URLs) round the strand, and the pixels that differ between them
  const hx = VP.p.x + VP.w.x * 6, hz = VP.p.z + VP.w.z * 6, T = g.zones.get('crags').trees?.group; if (T) T.visible = false;
  g.teleport(hx, hz, Math.atan2(-VP.w.x, -VP.w.z)); step(30); look(hx, VP.p.y - 2.5, hz, VP.p.x, VP.p.y - 3, VP.p.z);   // the free camera, level with the strand (it hangs from the crest 20 m over the floor)
  const cv = g.renderer.domElement, W = WIN, imgs = [], datas = [], V = new g.THREE.Vector3(), P = new g.THREE.Vector2();
  g.worldToScreen(V.set(VP.p.x + VP.w.x * 0.3, VP.p.y - 3, VP.p.z + VP.w.z * 0.3), g.camera, P); const px = P.x * (cv.width / innerWidth), py = P.y * (cv.height / innerHeight), x0 = Math.max(0, Math.round(px - W / 2)), y0 = Math.max(0, Math.round(py - W / 2));
  for (const t of [0, 1.3, 2.6]) { g.life.WIND.t.value = t; g.draw(); const c = document.createElement('canvas'); c.width = W; c.height = W; const x = c.getContext('2d'); x.drawImage(cv, x0, y0, W, W, 0, 0, W, W); datas.push(x.getImageData(0, 0, W, W)); imgs.push(c.toDataURL('image/png')); }
  const diff = (A, B) => { let n = 0; for (let i = 0; i < A.data.length; i += 4) if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) n++; return n; };
  out.imgs = imgs; out.diffs = [diff(datas[0], datas[1]), diff(datas[1], datas[2]), diff(datas[0], datas[2])]; out.crop = [x0, y0, W];
}
out.stats = { ...g.stats };
return out;
