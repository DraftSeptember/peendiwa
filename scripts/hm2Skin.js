// HM2: what the model costs per frame on the CPU (skinning 5k vertices + the bone poses). Browser body for g7Shot: a second model in a scratch scene, drawn 600 times from the walking pose.
const { createHeroModel } = await import('/src/char/heroModel.js'), { HERO } = await import('/src/char/body.js'), { ik2 } = await import('/src/char/rig.js');
const sc = new g.scene.constructor(), hm = createHeroModel(sc, HERO, ik2); await hm.loaded;
const p = g.hero.pose; for (let i = 0; i < 100; i++) hm.draw(p);
const one = n => { const t = performance.now(); for (let i = 0; i < n; i++) hm.draw(p); return (performance.now() - t) / n; };
return { msPerDraw: [one(600), one(600), one(600)].map(v => +v.toFixed(3)), verts: hm.mesh.geometry.attributes.position.count };
