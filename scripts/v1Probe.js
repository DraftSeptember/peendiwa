// V1 probe (scripts/v1Checks.mjs): lit side against shade side, measured on a thing built for it. A pale ball (the game's own toon material) floats 1.5 m over a pale square of ground (receives the sun's shadow), 5 m in front of the hero,
// seen from the side (the sun to the left or right of the picture). Read back from the drawn picture, 5x5 px means: the ball's lit side, its shade side, the ground in the sun and the ground in the ball's cast shadow.
// Returns { lit, shade, groundLit, groundShade } each { lum (0..255), blue ((b - r) / (r + g + b), higher = cooler), rgb }.
const T = g.THREE, step = n => g.step(n, 1 / 60), { toon } = await import('/src/render/toon.js');
const ui = document.getElementById('ui'); if (ui) ui.style.display = 'none';
g.goto('camp'); step(30); g.cam.setAspect(innerWidth / innerHeight);
const s = g.hero.s, sun = g.sunDir.clone().normalize(), hx = Math.hypot(sun.x, sun.z), side = new T.Vector3(-sun.z / hx, 0, sun.x / hx);   // the horizontal direction at right angles to the sun
const c0 = new T.Vector3(s.x + Math.sin(s.yaw) * 5, 0, s.z + Math.cos(s.yaw) * 5), gy = g.groundHeight(c0.x, c0.z) + 0.3, mat = toon('#e6e6e6');
const BG = Object.getPrototypeOf(T.SphereGeometry), FA = new T.SphereGeometry(1, 4, 2).attributes.position.constructor, pg = new BG();   // the debug handle has no PlaneGeometry: a 16 m square from the base classes
pg.setAttribute('position', new FA([-8, 0, -8, -8, 0, 8, 8, 0, 8, 8, 0, -8], 3)); pg.setAttribute('normal', new FA([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); pg.setIndex([0, 1, 2, 0, 2, 3]);
const plane = new T.Mesh(pg, mat), ball = new T.Mesh(new T.SphereGeometry(1.1, 32, 20), mat);
plane.position.set(c0.x, gy, c0.z); plane.receiveShadow = true; const c = new T.Vector3(c0.x, gy + 1.5, c0.z); ball.position.copy(c); ball.castShadow = true; ball.receiveShadow = true; g.scene.add(plane, ball);
step(10);
const cam = c.clone().addScaledVector(side, 6.5); cam.y += 0.6; g.camera.position.copy(cam); g.camera.lookAt(c.x, c.y - 0.5, c.z); g.camera.updateMatrixWorld(); g.scene.updateMatrixWorld(true); g.draw();
const cv = g.renderer.domElement, t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height; const c2 = t.getContext('2d', { willReadFrequently: true }); c2.drawImage(cv, 0, 0);
const toCam = cam.clone().sub(c).normalize(), at = p => { const q = p.clone().project(g.camera), r = g.worldToScreen(p, g.camera), k = cv.width / g.lens.size.w; const d = c2.getImageData(Math.round(r.x * k) - 2, Math.round(r.y * k) - 2, 5, 5).data; let R = 0, G = 0, B = 0; for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; } R /= 25; G /= 25; B /= 25; return { lum: +(0.299 * R + 0.587 * G + 0.114 * B).toFixed(1), blue: +((B - R) / (R + G + B)).toFixed(4), rgb: [R, G, B].map(v => Math.round(v)), x: +(r.x / g.lens.size.w).toFixed(2), y: +(r.y / g.lens.size.h).toFixed(2) }; };
const nl = sun.clone().multiplyScalar(0.9).addScaledVector(toCam, 0.45).normalize(), ns = sun.clone().multiplyScalar(-0.9).addScaledVector(toCam, 0.45).normalize();
const shadowAt = c.clone().addScaledVector(sun, -(c.y - gy) / sun.y), litAt = shadowAt.clone().addScaledVector(side, 3); litAt.y = gy;   // the shadow on the ground, and ground in the sun at the same height on the screen but nearer
const out = { lit: at(c.clone().addScaledVector(nl, 1.1)), shade: at(c.clone().addScaledVector(ns, 1.1)), groundLit: at(litAt), groundShade: at(shadowAt) };
out.sun = sun.toArray().map(v => +v.toFixed(2)); out.shadowAt = shadowAt.toArray().map(v => +v.toFixed(2));
g.scene.remove(plane, ball);
return out;
