// N6: the campfire at My Camp. Build (a ring of stones and logs pops up, then the lighting flick), add wood (bigger and brighter for a while), sit on a log (low, cosy camera),
// roast a marshmallow (hold: white -> gold -> burnt; golden gives the "Cozy" buff). No real light: the glow is an additive sprite and an additive decal on the ground, the flames are one
// mesh of five tongues, the embers and the smoke are one particle mesh each. Draw calls: the pit 1, flames 1, embers 1, smoke 1, glow 2, the stick 1 while roasting.
import * as THREE from 'three';
import { newPose, ik2, JOINTS } from '../char/rig.js';
import { input } from '../core/input.js';
import { L } from './campLayout.js';
import { part, solid, propMat } from './campProps.js';
import { groundHeight } from './terrain.js';
import { getCamp, setCamp } from '../core/save.js';
import { t } from '../data/lang.js';
import { damp } from '../core/ease.js';

export const K = { fuel0: 70, fuelMax: 170, wood: 45, boostT: 45, flick: 1.3, seat: 0.7, roast: { secs: 7, gold: [0.55, 0.82], burnt: 0.93, min: 0.12 }, buffMs: 5 * 60 * 1000 };
const UP = new THREE.Vector3(0, 1, 0), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = x => x * x * (3 - 2 * x), wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
let tex = null;
export const radial = () => { if (tex) return tex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); tex = new THREE.CanvasTexture(c); return tex; };
export const mallowColor = p => { const S = [[0, '#fbf7ee'], [0.4, '#f2e4c4'], [0.55, '#ebc25a'], [0.7, '#d99a2b'], [0.82, '#8a5a2a'], [0.93, '#3b2a22'], [1, '#1d1714']]; let i = 1; while (i < S.length - 1 && p > S[i][0]) i++; const a = S[i - 1], b = S[i]; return new THREE.Color(a[1]).lerp(new THREE.Color(b[1]), clamp((p - a[0]) / (b[0] - a[0]))); };

// one Points mesh with a size and an alpha per particle (the points' pixel size follows the drawing buffer like three's own PointsMaterial)
function puffs(n, { additive, color, renderer }) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), sa = new Float32Array(n * 2);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sa', new THREE.BufferAttribute(sa, 2));
  const m = new THREE.ShaderMaterial({ uniforms: { map: { value: radial() }, col: { value: new THREE.Color(color) }, scale: { value: 400 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec2 sa; varying float vA; uniform float scale; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = sa.x * scale / -mv.z; vA = sa.y; }',
    fragmentShader: 'uniform sampler2D map; uniform vec3 col; varying float vA; void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(col, a); }' });
  const mesh = new THREE.Points(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4;
  const v = new THREE.Vector2(); mesh.onBeforeRender = () => { renderer.getDrawingBufferSize(v); m.uniforms.scale.value = v.y / 2; };
  return { mesh, pos, sa, n, dirty() { g.attributes.position.needsUpdate = true; g.attributes.sa.needsUpdate = true; } };
}

export function createCampfire({ group, hero, cam, camera, modes, input: inp = input, camp, colliders, journal, renderer }) {
  const [fx, fz] = L.fire, fy = groundHeight(fx, fz), saved = getCamp();
  let state = saved.fire ? 'unlit' : 'none', fuel = 0, boost = 0, lightK = 0, buildT = saved.fire ? 99 : -1, lightQ = false, ringCol = null;
  const api = { K, get state() { return state; }, get fuel() { return fuel; }, get level() { return lv; }, get sitting() { return S.want; }, get seatK() { return S.k; }, get roasting() { return R.on; }, get roastP() { return R.p; }, get last() { return R.last; }, get cosyK() { return sm(S.k) * Math.min(1, lightK); }, seatI: () => S.i };
  let lv = 0;

  // ---- the pit: stones, ash, logs (one mesh, local to the fire)
  const P = [part(new THREE.CylinderGeometry(0.52, 0.52, 0.03, 12), '#3a3330', 0, 0.015, 0)];
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.2, r = 0.62 + (i % 2) * 0.04; P.push(part(new THREE.IcosahedronGeometry(0.17 + (i % 3) * 0.015, 0), i % 2 ? '#a8a38e' : '#8d8a78', Math.sin(a) * r, 0.1, Math.cos(a) * r, a * 3, 0.2 * (i % 2), 0).scale(1.1, 0.75, 1)); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.5; P.push(part(new THREE.CylinderGeometry(0.075, 0.075, 0.9, 6), i % 2 ? '#7a5a3c' : '#8a6f55', Math.sin(a) * 0.26, 0.36, Math.cos(a) * 0.26, a, -0.55, 0)); }
  const pit = solid(P, 'fire-pit'); pit.position.set(fx, fy, fz); pit.visible = state !== 'none'; group.add(pit);
  if (saved.fire) { ringCol = { x: fx, z: fz, r: 0.78, h: 0.5 }; colliders.push(ringCol); }

  // ---- flames: five tongues in one geometry, animated on the CPU
  const T = [[0, 0, 0.22, 1.05], [0.17, 0.05, 0.15, 0.7], [-0.15, 0.1, 0.15, 0.62], [0.04, -0.17, 0.14, 0.58], [-0.06, 0.16, 0.13, 0.5]], tg = [], base = [], ranges = [];
  for (const [ox, oz, w, h] of T) {
    let g = new THREE.ConeGeometry(1, 1, 6, 1, true).translate(0, 0.5, 0).toNonIndexed(); const p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color('#ffd23a'), b = new THREE.Color('#ff5a1f'), q = new THREE.Color();
    for (let i = 0; i < p.count; i++) { q.copy(a).lerp(b, clamp(p.getY(i) * 1.1)); c.set([q.r, q.g, q.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); ranges.push([tg.reduce((n, x) => n + x.attributes.position.count, 0), p.count]); base.push(new Float32Array(p.array)); tg.push(g);
  }
  const fg = new THREE.BufferGeometry(), N = ranges.reduce((n, r) => n + r[1], 0); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(tg.flatMap(g => [...g.attributes.color.array])), 3));
  const flame = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); flame.frustumCulled = false; flame.position.set(fx, fy + 0.12, fz); flame.visible = false; flame.name = 'fire-flames'; group.add(flame);
  function shape(t) {
    const pos = fg.attributes.position.array;
    T.forEach(([ox, oz, w, h], i) => {
      const H = h * lv * (0.88 + 0.2 * Math.sin(t * 8 + i * 1.9) + 0.07 * Math.sin(t * 17 + i * 3)), W = w * (0.6 + 0.5 * Math.min(lv, 1.3)), [s, n] = ranges[i], b = base[i], sx = Math.sin(t * 3.1 + i * 2.1) * 0.1 * lv, sz = Math.cos(t * 2.6 + i * 1.3) * 0.1 * lv;
      for (let k = 0; k < n; k++) { const y = b[k * 3 + 1], o = (s + k) * 3; pos[o] = ox + b[k * 3] * W + sx * y * y; pos[o + 1] = y * H; pos[o + 2] = oz + b[k * 3 + 2] * W + sz * y * y; }
    });
    fg.attributes.position.needsUpdate = true;
  }

  // ---- glow: a halo (a plane that faces the camera: the build has no Sprite shader, see vite.config.js) and a decal on the ground (both additive, no lights)
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: radial(), color: '#ffa648', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0 })); halo.position.set(fx, fy + 0.85, fz); halo.visible = false; halo.renderOrder = 3; halo.name = 'fire-halo'; group.add(halo);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radial(), color: '#ff9232', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3 }));
  glow.position.set(fx, fy + 0.07, fz); glow.visible = false; glow.renderOrder = 2; glow.name = 'fire-glow'; group.add(glow);
  // ---- embers and smoke
  const em = puffs(36, { additive: true, color: '#ffab45', renderer }), sk = puffs(14, { additive: false, color: '#cfc9bd', renderer }); group.add(em.mesh, sk.mesh); em.mesh.visible = sk.mesh.visible = false; em.mesh.name = 'fire-embers'; sk.mesh.name = 'fire-smoke';
  const pe = Array.from({ length: em.n }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.1 })), ps = Array.from({ length: sk.n }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0 }));
  let seed = 7; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  let accE = 0, accS = 0;
  const spawnE = (burst = 1) => { const p = pe.find(q => q.life <= 0); if (!p) return; const a = rnd() * 6.28, r = rnd() * 0.25 * burst; Object.assign(p, { life: 1, max: 1.1 + rnd() * 1.5, x: Math.sin(a) * r, y: 0.35 + rnd() * 0.2, z: Math.cos(a) * r, vx: (rnd() - 0.5) * 0.35 * burst, vy: 0.7 + rnd() * 0.9, vz: (rnd() - 0.5) * 0.35 * burst, s: 0.07 + rnd() * 0.07 }); };
  const spawnS = () => { const p = ps.find(q => q.life <= 0); if (p) Object.assign(p, { life: 1, max: 3.6 + rnd() * 1.2, x: (rnd() - 0.5) * 0.3, y: 1.0, z: (rnd() - 0.5) * 0.3 }); };
  function particles(dt, t) {
    accE += dt * 16 * lv; while (accE > 1) { accE--; spawnE(); }
    accS += dt * 2.4 * Math.min(1, lv * 1.2); while (accS > 1) { accS--; spawnS(); }
    pe.forEach((p, i) => { if (p.life > 0) { p.life -= dt / p.max; p.x += p.vx * dt + Math.sin(t * 3 + i) * 0.004; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= 1 - dt * 0.25; } const o = i * 3; em.pos[o] = fx + p.x; em.pos[o + 1] = fy + p.y; em.pos[o + 2] = fz + p.z; em.sa[i * 2] = p.s; em.sa[i * 2 + 1] = p.life > 0 ? Math.min(1, p.life * 2.2) * (0.7 + 0.3 * Math.sin(t * 20 + i * 5)) : 0; });
    ps.forEach((p, i) => { if (p.life > 0) { p.life -= dt / p.max; p.y += dt * (0.75 + (1 - p.life) * 0.3); p.x += dt * 0.22; p.z += dt * 0.08; } const k = 1 - p.life, o = i * 3; sk.pos[o] = fx + p.x; sk.pos[o + 1] = fy + p.y; sk.pos[o + 2] = fz + p.z; sk.sa[i * 2] = 0.5 + k * 1.3; sk.sa[i * 2 + 1] = p.life > 0 ? Math.min(1, k * 6) * p.life * 0.3 : 0; });
    em.dirty(); sk.dirty();
  }

  // ---- fire actions
  function ignite() {
    if (state === 'lit') return false; state = 'lit'; fuel = K.fuel0; boost = 0; lightK = 0; for (let i = 0; i < 14; i++) spawnE(2.4); camp.toast(t('campLit')); return true;
  }
  api.build = () => {
    if (state === 'none') { state = 'unlit'; buildT = 0; lightQ = true; setCamp(c => { c.fire = true; }); ringCol ||= (colliders.push({ x: fx, z: fz, r: 0.78, h: 0.5 }), colliders[colliders.length - 1]); pit.visible = true; return true; }
    if (state === 'unlit') return ignite();
    return false;
  };
  api.addWood = () => {
    if (state !== 'lit') { camp.toast(t('campNoFire')); return false; }
    fuel = Math.min(K.fuelMax, fuel + K.wood); boost = Math.min(1, boost + 0.85); for (let i = 0; i < 10; i++) spawnE(2); camp.toast(t('campWoodOn')); return true;
  };

  // ---- sitting: the hero lerps onto the log, the pose blends to a sitting pose, the camera goes low beside and behind
  const S = { k: 0, want: false, i: -1, from: [0, 0], yaw0: 0 }, R = { on: false, p: 0, reach: 0, last: null }, sp = newPose(), tmpCam = new THREE.PerspectiveCamera(), v = new THREE.Vector3(), tgt = new THREE.Vector3();
  const f3 = new THREE.Vector3(), r3 = new THREE.Vector3(), hip = new THREE.Vector3(), foot = new THREE.Vector3(), sh = new THREE.Vector3(), hand = new THREE.Vector3(), pole = new THREE.Vector3();
  api.sit = i => {
    if (S.want || i < 0 || i >= L.seats.length || camp.restT >= 0 || modes.mode !== 'walk') return false;
    S.want = true; S.i = i; S.from = [hero.s.x, hero.s.z]; S.yaw0 = hero.s.yaw; camp.own.add('sit'); modes.uiOpen = true; return true;
  };
  api.stand = () => { if (!S.want) return false; roastEnd(true); S.want = false; return true; };
  function sitPose(seat, y, reach) {
    f3.set(Math.sin(seat.face), 0, Math.cos(seat.face)); r3.set(-f3.z, 0, f3.x);
    sp.hips.set(seat.x, y + 0.38 + 0.14, seat.z).addScaledVector(f3, -0.03);
    sp.tail.copy(sp.hips).addScaledVector(f3, -0.2).addScaledVector(UP, 0.08);
    sp.chest.copy(sp.hips).addScaledVector(UP, 0.42).addScaledVector(f3, 0.03 + 0.07 * reach);
    sp.neck.copy(sp.chest).addScaledVector(UP, 0.17).addScaledVector(f3, 0.02);
    sp.head.copy(sp.neck).addScaledVector(UP, 0.17).addScaledVector(f3, 0.05);
    for (const k of ['l', 'r']) {
      const sd = k === 'l' ? 1 : -1;
      hip.copy(sp.hips).addScaledVector(r3, sd * 0.1); foot.set(seat.x + f3.x * 0.62 + r3.x * sd * 0.17, 0, seat.z + f3.z * 0.62 + r3.z * sd * 0.17); foot.y = groundHeight(foot.x, foot.z) + 0.07;
      sp[k + 'Foot'].copy(foot); pole.copy(f3).addScaledVector(UP, 0.5); ik2(hip, foot, 0.46, 0.46, pole, sp[k + 'Knee']);
      sh.copy(sp.chest).addScaledVector(r3, sd * 0.2).addScaledVector(UP, -0.07); sp[k + 'Sh'].copy(sh);
      hand.copy(sp[k + 'Knee']).addScaledVector(UP, 0.05).addScaledVector(r3, -sd * 0.02); const hold = new THREE.Vector3().copy(sh).addScaledVector(f3, 0.52).addScaledVector(UP, -0.1).addScaledVector(r3, -sd * 0.06 - 0.04); hand.lerp(hold, reach);
      sp[k + 'Hand'].copy(hand); pole.copy(f3).multiplyScalar(-0.5).addScaledVector(r3, sd * 0.6).addScaledVector(UP, -0.2); ik2(sh, hand, 0.39, 0.39, pole, sp[k + 'El']);
    }
  }
  // ---- roasting: hold = the marshmallow is in the flames; let go = eat it
  const sA = part(new THREE.CylinderGeometry(0.014, 0.011, 1.25, 5), '#8a6f55', 0, 0, 0.55, 0, Math.PI / 2), sB = part(new THREE.CapsuleGeometry(0.055, 0.07, 3, 8), '#ffffff', 0, 0, 1.2, 0, Math.PI / 2), mstart = sA.attributes.position.count;
  const stick = solid([sA, sB], 'stick'); stick.visible = false; stick.castShadow = false; group.add(stick);
  const mcol = stick.geometry.attributes.color, paintMallow = p => { const c = mallowColor(p); for (let i = mstart; i < mcol.count; i++) mcol.setXYZ(i, c.r, c.g, c.b); mcol.needsUpdate = true; };
  api.roastStart = () => { if (!S.want || S.k < 0.9 || state !== 'lit' || R.on) return false; R.on = true; R.p = 0; R.last = null; paintMallow(0); return true; };
  function roastEnd(cancel = false) {
    if (!R.on) return null; R.on = false; stick.visible = false; if (cancel) return null;
    const p = R.p, [g0, g1] = K.roast.gold; const r = p < K.roast.min ? null : p < g0 ? 'raw' : p <= g1 ? 'gold' : 'burnt'; R.last = r && { r, p };
    if (r === 'gold') { setCamp(c => { c.buff = { id: 'cozy', until: Date.now() + K.buffMs }; }); camp.hud?.buff(); camp.toast(t('campGold')); } else if (r === 'raw') camp.toast(t('campRaw')); else if (r === 'burnt') camp.toast(t('campBurnt'));
    return r;
  }
  api.roastEnd = () => roastEnd();

  api.update = function (dt, t) {
    // build: the ring pops up (0.6 s), then it lights
    if (buildT >= 0 && buildT < 99) { buildT += dt; const k = clamp(buildT / 0.6); pit.scale.setScalar(k < 1 ? 0.2 + 0.9 * sm(k) + Math.sin(k * Math.PI) * 0.12 : 1); if (k >= 1) { pit.scale.setScalar(1); buildT = 99; if (lightQ) { lightQ = false; ignite(); } } }
    // the fire
    boost = Math.max(0, boost - dt / K.boostT);
    if (state === 'lit') { fuel -= dt; if (fuel <= 0) { fuel = 0; state = 'unlit'; camp.toast(t('campOut')); if (R.on) roastEnd(true); } }
    lightK = clamp(lightK + (state === 'lit' ? dt / K.flick : -dt / 2.4));
    const eased = state === 'lit' ? 1 - Math.pow(1 - lightK, 3) * (1 + Math.sin(lightK * 9) * 0.1) : sm(lightK);
    lv = eased * (0.55 + 0.45 * clamp(fuel / 50)) * (1 + 0.55 * boost) * (state === 'lit' || lightK > 0 ? 1 : 0);
    const on = lv > 0.02, fl = 0.92 + 0.08 * Math.sin(t * 11) + 0.04 * Math.sin(t * 23.7);
    flame.visible = on; if (on) shape(t);
    halo.visible = glow.visible = on; halo.material.opacity = clamp(0.55 * lv * fl, 0, 0.75); halo.scale.setScalar(2.6 + 2.2 * lv); halo.quaternion.copy(camera.quaternion); halo.position.y = fy + 0.7 + 0.3 * lv;
    glow.material.opacity = clamp(0.5 * lv * fl, 0, 0.7); glow.scale.setScalar(2.2 + 1.8 * lv);
    em.mesh.visible = sk.mesh.visible = on || pe.some(p => p.life > 0) || ps.some(p => p.life > 0); if (em.mesh.visible) particles(dt, t);
    // sitting
    if (S.want && !R.on && !camp.own.has('rest') && inp.move().mag > 0.4) S.want = false;   // walk away: stand up
    S.k = clamp(S.k + (S.want ? dt : -dt) / K.seat); const e = sm(S.k);
    if (S.i >= 0 && S.k > 0) {
      const seat = L.seats[S.i], sy = groundHeight(seat.x, seat.z);
      if (S.want) { hero.s.x = S.from[0] + (seat.x - S.from[0]) * e; hero.s.z = S.from[1] + (seat.z - S.from[1]) * e; hero.s.yaw = S.yaw0 + wrap(seat.face - S.yaw0) * e; }
      hero.s.speed = 0; hero.s.vx = hero.s.vz = 0;
      R.reach += ((R.on ? 1 : 0) - R.reach) * damp(5, dt);
      sitPose(seat, sy, R.reach); for (const j of JOINTS) hero.pose[j].lerp(sp[j], e);
      // the cosy camera: low, a little to the side and behind the hero, looking over the fire
      const dx = Math.sin(seat.face + Math.PI), dz = Math.cos(seat.face + Math.PI);
      v.set(seat.x + dx * 1.9 - dz * 1.0, sy + 1.05, seat.z + dz * 1.9 + dx * 1.0); tgt.set(fx * 0.8 + seat.x * 0.2, fy + 0.8, fz * 0.8 + seat.z * 0.2);
      tmpCam.position.copy(v); tmpCam.lookAt(tgt); camera.position.lerp(v, e); camera.quaternion.slerp(tmpCam.quaternion, e); camera.updateMatrixWorld();
      if (R.on) {   // the stick: from the hand towards the flames
        R.p += dt / K.roast.secs * clamp(lv, 0.55, 1.4); if (R.p >= 1) { R.p = 1; roastEnd(); }
        const h = hero.pose.rHand; stick.visible = R.on && R.reach > 0.5; stick.position.copy(h); tgt.set(fx, fy + 0.5, fz).sub(h); stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tgt.normalize()); stick.updateMatrixWorld(); paintMallow(R.p);
      }
    }
    if (!S.want && S.k === 0 && camp.own.has('sit')) { camp.own.delete('sit'); modes.uiOpen = !!(journal.open || journal.sent || camp.own.size); }
  };
  inp.on('key', c => { if (c === 'Escape' && S.want && !journal.open) api.stand(); });
  api.debug = () => ({ state, fuel: +fuel.toFixed(1), lv: +lv.toFixed(2), boost: +boost.toFixed(2), lightK: +lightK.toFixed(2), sit: S.want, seatK: +S.k.toFixed(2), roast: R.on, p: +R.p.toFixed(2), last: R.last, pit: pit.visible });
  return api;
}
