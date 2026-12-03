// G11: the six hold types on one sheet, drawn with the game's own hold geometry/material, in front of the camera (screenshot body for g7Shot.mjs, ?debug).
// `const ROCK='hub'|'garden'|'shell'|'drip'` is put in front of this text by g11Sheet.sh. The screenshot is the result.
const W = await import('/src/climb/wall.js'), T = g.THREE, cam = g.camera, TY = ['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp'];
const PAL = { hub: ['#e9e2cf', '#a9aca0'], garden: ['#e8e3c8', '#8fa877'], shell: ['#f3ecd6', '#b5b4a0'], drip: ['#e9e2cf', '#8f93a8'] }[ROCK];
if (!cam.parent) g.scene.add(cam);
const grp = new T.Group(); grp.position.set(0, 0, -1.9); cam.add(grp);
const back = new T.Mesh(new T.PlaneGeometry(5, 3.4), new T.MeshToonMaterial({ color: ROCK === 'drip' ? PAL[1] : PAL[0] })); back.position.z = 0; grp.add(back);
const mat = W.holdMat();
TY.forEach((type, k) => { const hs = W.holdGeos({ i: 3, type, rest: false, shade: ROCK === 'drip' }, PAL); const m = new T.Matrix4().makeTranslation((k % 3 - 1) * 0.62, (k < 3 ? 0.3 : -0.3), 0); for (const q of hs) { q.applyMatrix4(m); grp.add(new T.Mesh(q, mat)); } });
g.step(2);
