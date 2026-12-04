// G13b: the six hold types at reveal 0 / 0.5 / 1 (rows), drawn with the game's own geometry and material, in front of the camera (screenshot body for g7Shot.mjs, ?debug).
// `const ROCK='hub'|'drip'` is put in front of this text by g13bSheet.sh. Columns: jug, tufa, pocket, pinch, sloper, crimp.
const W = await import('/src/climb/wall.js'), T = g.THREE, cam = g.camera, TY = ['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp'];
const PAL = { hub: ['#e9e2cf', '#a9aca0'], drip: ['#e9e2cf', '#8f93a8'] }[ROCK];
if (!cam.parent) g.scene.add(cam);
const grp = new T.Group(); grp.position.set(0, 0, -2.5); cam.add(grp);
const back = new T.Mesh(new T.PlaneGeometry(7, 4.6), new T.MeshToonMaterial({ color: ROCK === 'drip' ? PAL[1] : PAL[0] })); grp.add(back);
const mat = W.holdMat();
[0, 0.5, 1].forEach((rv, r) => TY.forEach((type, k) => { const hs = W.holdGeos({ i: 3, type, rest: false, shade: ROCK === 'drip' }, PAL); const m = new T.Matrix4().makeTranslation((k - 2.5) * 0.52, (1 - r) * 0.64, 0); for (const q of hs) { q.attributes.rv.array.fill(rv); q.applyMatrix4(m); const me = new T.Mesh(q, mat); me.frustumCulled = false; grp.add(me); } }));
document.getElementById('ui').style.display = 'none';
g.step(2);
