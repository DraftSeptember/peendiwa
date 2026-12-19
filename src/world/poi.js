// N10 places to see (island.json `poi`, part of the hiking chunk, see trails.js). Each has a stand point (`at`, a post with a yellow plate) and a target (`look`: x, z, metres
// above the ground or the sea). Near the post a "Look" pill (or F): a short wide camera moment (the camera swings back and up from you towards the target, the view widens),
// a paper caption with the place's name and its one-line note, and the place goes into the journal (save.js hike.seen; the journal's Trails page lists it).
// Three places have a prop of their own, built the first time you come near (one mesh each): the sea arch, the old tree and the fern falls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { part, propMat } from './campProps.js';
import { landmarkTree } from './treeKit.js';
import { drape, embed } from './footing.js';
import { inkEl } from '../ui/ink.js';
import { t, onLang } from '../data/lang.js';
import { getHike, setHike, today } from '../core/save.js';
import { dock } from '../ui/theme.js';   // N8: the UI kit's corners
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

export const LOOK = { move: 4.9, sec: 4.6, back: [4, 8], up: [1.4, 4.2], swing: 1.6, fov: 14, clear: 4.5, tilt: 0.12, pillR: 3.4, pillDY: 4, propShow: 150 };
const ease = k => k * k * (3 - 2 * k);

// ---- the props (local frame: +z faces the stand point)
// O1b: foot(g): a part that stands in the ground (embed: down if it floats, cut away under the ground); foot(g, lift): flat on the ground (drape: a pool, its foam)
const foot = (g, lift) => { g.userData.foot = lift ?? 'embed'; return g; };
function arch(SEA) {
  const P = [], top = new THREE.TorusGeometry(4.4, 1.45, 5, 11, Math.PI);   // the half ring stands in the x-y plane
  P.push(part(top, '#a79a88', 0, SEA + 3.2, 0));
  for (const s of [-1, 1]) { P.push(foot(part(new THREE.CylinderGeometry(1.5, 2.2, 6.5, 7), '#9a8e7d', s * 4.4, SEA + 0.1, 0, s))); P.push(part(new THREE.DodecahedronGeometry(1.6, 0), '#b3a794', s * 5.6, SEA - 0.2, 0.8, s * 2)); }
  P.push(part(new THREE.DodecahedronGeometry(1.1, 0), '#a79a88', -1.2, SEA + 8.6, 0.2, 1.1));
  return { parts: P, cols: [] };
}
function tree(y) {   // V2: the crown and trunk are treeKit's oak (round leaf clumps, branches), 9.5 m to the kit's unit; the roots and the boulder stay
  const P = [], K = landmarkTree(), g = new THREE.BufferGeometry(), S = 9.5, pos = Float32Array.from(K.pos, v => v * S);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(K.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(K.col, 3));
  g.translate(0, y, 0); P.push(foot(g));
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.4, g = new THREE.CylinderGeometry(0.22, 0.42, 2.6, 5); P.push(foot(part(g, '#6e5035', Math.sin(a) * 1.5, y + 0.35, Math.cos(a) * 1.5, a, 1.15 * Math.cos(a), -1.15 * Math.sin(a)))); }
  P.push(foot(part(new THREE.DodecahedronGeometry(1.05, 0), '#9c978a', 1.6, y + 0.55, 1.1, 0.6)));   // the boulder in its roots
  return { parts: P, cols: [{ x: 0, z: 0, r: 1.6, h: 12 }] };
}
function falls(y) {
  const P = [];
  P.push(foot(part(new THREE.DodecahedronGeometry(2.6, 0), '#8f8b7c', 0, y + 1.4, -0.6, 0.3)), foot(part(new THREE.DodecahedronGeometry(2.2, 0), '#7d8a68', -2.2, y + 2.4, -1.2, 1.2)), foot(part(new THREE.DodecahedronGeometry(2.0, 0), '#86917a', 2.1, y + 2.6, -1.4, 2.1)));
  P.push(part(new THREE.BoxGeometry(2.4, 0.5, 2.6), '#6f8a5a', 0, y + 4.1, -0.8));   // the mossy lip
  const water = new THREE.PlaneGeometry(1.1, 3.9); P.push(part(water, '#cfeef0', 0, y + 2.15, 1.65, 0, -0.12));
  const pool = new THREE.CircleGeometry(2.4, 14); pool.rotateX(-Math.PI / 2); P.push(foot(part(pool, '#6fb8c4', 0, y + 0.06, 3.4), 0.03));
  const foam = new THREE.CircleGeometry(0.9, 9); foam.rotateX(-Math.PI / 2); P.push(foot(part(foam, '#eef8f6', 0, y + 0.08, 2.3), 0.045));
  for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; P.push(foot(part(new THREE.IcosahedronGeometry(0.36, 0), k % 2 ? '#9c978a' : '#a8a394', Math.sin(a) * 2.6, y + 0.1, 3.4 + Math.cos(a) * 2.6, k))); }
  for (const [x, z] of [[-1.8, 1.4], [1.9, 1.2], [-3.1, 0.3]]) P.push(foot(part(new THREE.ConeGeometry(0.55, 1.1, 5), '#5f9a55', x, y + 0.45, z)));   // ferns
  return { parts: P, cols: [{ x: 0, z: -0.8, r: 2.6, h: 5 }, { x: -2.2, z: -1.2, r: 2, h: 5 }, { x: 2.1, z: -1.4, r: 1.9, h: 5 }] };
}

export function createPoi(env) {
  const { D, scene, camera, hero, modes, groundHeight, SEA, colliders, ui } = env;
  const list = D.poi.map(p => ({ ...p, prop: p.prop ? { kind: p.prop, mesh: null } : null }));
  const name = id => t('poi')[id]?.[0] ?? id, line = id => t('poi')[id]?.[1] ?? '';
  const S = { look: null, near: null };
  ui.pill('look', () => look(S.near), 181);

  function build(p) {   // the prop, facing the stand point
    const [x, z] = p.propAt, yaw = Math.atan2(p.at[0] - x, p.at[1] - z), y = groundHeight(x, z);
    const made = p.prop.kind === 'arch' ? arch(SEA) : p.prop.kind === 'tree' ? tree(y) : falls(y);
    const parts = made.parts.map(g => { g.rotateY(yaw).translate(x, 0, z); const f = g.userData.foot; return f === 'embed' ? embed(g, groundHeight) : f !== undefined ? drape(g, groundHeight, f) : g; });   // O1b: in place (world space), each foot on the ground
    const m = new THREE.Mesh(mergeGeometries(parts), propMat()); made.parts.forEach(g => g.dispose()); parts.forEach(g => g.dispose());
    m.receiveShadow = true; m.castShadow = p.prop.kind !== 'falls';   // the falls' low rocks and water add little shadow (budget)
    m.name = 'poi-' + p.id; scene.add(m);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const q of made.cols) colliders.push({ x: x + q.x * c + q.z * s, z: z - q.x * s + q.z * c, r: q.r, h: q.h, poi: p.id });
    p.prop.mesh = m;
  }

  // ---- the caption under the Look
  const cap = document.createElement('div'); cap.id = 'lookcap'; cap.className = 'inked'; cap.setAttribute('role', 'status');
  cap.style.cssText = 'position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:31;display:none;max-width:min(440px,calc(100vw - 32px));padding:10px 18px 12px;text-align:center;pointer-events:none;line-height:1.35';
  (document.getElementById('ui') || document.body).append(cap); dock(cap, 'bc', 10);   // N8: above the pill row
  const capHtml = p => `<b style="display:block;font-size:var(--fs-h)">${name(p.id)}</b><small style="display:block;font-size:15px">${line(p.id)}</small><em style="display:block;font-size:var(--fs-s);margin-top:4px;color:#a94722;font-style:normal;font-weight:700">${t('lookSaved')}</em>`;
  onLang(() => { if (S.look) cap.innerHTML = capHtml(S.look.p); });

  const v = new THREE.Vector3(), w = new THREE.Vector3(), ray = new THREE.Raycaster(), rd = new THREE.Vector3();
  const shownUp = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  function hitAlong(a, dir, far) {   // anything drawn (ground, rock, trees, props of the shown zones, the far island) within `far` of a along dir
    ray.set(a, dir); ray.near = 0.15; ray.far = far;
    return ray.intersectObjects(env.occl?.() ?? [], true).some(h => shownUp(h.object) && !h.object.material?.transparent);
  }
  const blocked = (a, b) => { const d = a.distanceTo(b); return d > 0.5 && hitAlong(a, rd.subVectors(b, a).normalize(), d - 0.4); };
  const fw = new THREE.Vector3(), rt = new THREE.Vector3(), up3 = new THREE.Vector3(), dir = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const FRAME = [[-0.6, 0.32], [0.6, 0.32], [-0.6, -0.22], [0.6, -0.22], [0, 0.5], [-0.3, 0.1], [0.3, 0.1], [0, 0], [-0.25, -0.25], [0.25, -0.25]];
  function cluttered(C, M) {   // something right in front of the lens (a trunk, a crown, a far-forest blob) across the picture
    fw.subVectors(M, C).normalize(); rt.crossVectors(fw, Y).normalize(); up3.crossVectors(rt, fw);
    return FRAME.some(([x, y]) => hitAlong(C, dir.copy(fw).addScaledVector(rt, x).addScaledVector(up3, y).normalize(), LOOK.clear));
  }
  // where the camera goes: behind you (away from the view), turned to the side and pulled in until nothing hides you or the view and nothing stands right in front of the
  // lens (tested once, when the Look starts)
  function pose(s, tg, camUp) {   // camUp: a place that wants the camera higher (the summit: over the edge of the top)
    const dx = tg.x - s.x, dz = tg.z - s.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, F = new THREE.Vector3(s.x + ux * 8, Math.max(s.y + 1, groundHeight(s.x + ux * 8, s.z + uz * 8) + 1.6), s.z + uz * 8), C = new THREE.Vector3(), M = new THREE.Vector3().lerpVectors(s, F, 0.5);
    // O7: where the walking camera already stands on the way the Look would go (the Coast Rock: you look the way the camera looks), the first pass wants the camera at least
    // MOVE m from where it is half way through, so the moment is a swing and not a stand-still; the second pass takes any clear place as before
    const cam0 = camera.position;
    for (const far of [LOOK.move, 0]) for (const back of [LOOK.back[1], 5.5, 3.6]) for (const a of [0, 0.5, -0.5, 0.95, -0.95, 1.4, -1.4]) {
      const bx = -(ux * Math.cos(a) - uz * Math.sin(a)), bz = -(uz * Math.cos(a) + ux * Math.sin(a)), up = camUp ?? (back > 5 ? LOOK.up[1] : 3);
      const clear = [0.45, 1].every(e => {   // halfway and at the end of the move (as looking() places the camera)
        const bk = back * (0.55 + 0.45 * e), sw = LOOK.swing * (2 * e - 1);
        C.set(s.x + bx * bk - bz * sw, s.y + LOOK.up[0] + (up - LOOK.up[0]) * e, s.z + bz * bk + bx * sw); const gy = groundHeight(C.x, C.z) + 0.8; if (C.y < gy) C.y = gy;
        return (e === 1 || C.distanceTo(cam0) >= far) && !blocked(C, s) && !blocked(C, F) && !cluttered(C, M);
      });
      if (clear) return { bx, bz, back, up, a };
    }
    return { bx: -ux, bz: -uz, back: 2.6, up: 2, a: 0, close: true };
  }
  function look(p) {
    if (!p || S.look || modes.mode !== 'walk' || modes.uiOpen) return false;
    const [tx, tz, th] = p.look, ty = Math.max(groundHeight(tx, tz), SEA) + th, s = new THREE.Vector3(hero.s.x, hero.s.y + 1.5, hero.s.z), tg = new THREE.Vector3(tx, ty, tz);
    const t0 = performance.now(); S.look = { p, t: 0, s, tg, fov: camera.fov, pose: pose(s, tg, p.camUp) }; S.look.poseMs = Math.round(performance.now() - t0);
    modes.uiOpen = true;
    const first = !getHike().seen[p.id]; if (first) setHike(h => { h.seen[p.id] = today(); });
    S.look.first = first;
    cap.innerHTML = capHtml(p); cap.style.display = 'block'; cap.style.opacity = 1; inkEl(cap, { r: 14, fill: '#f8f0da', seed: 183 });
    return true;
  }
  function looking(dt) {
    const L = S.look; L.t += dt; const k = Math.min(1, L.t / LOOK.sec), e = ease(k);
    const dx = L.tg.x - L.s.x, dz = L.tg.z - L.s.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, Q = L.pose;
    const back = Q.back * (0.55 + 0.45 * e), up = LOOK.up[0] + (Q.up - LOOK.up[0]) * e, sw = (Q.close ? 0.4 : LOOK.swing) * (2 * e - 1);   // back and up along the chosen side, a slow sideways drift
    camera.position.set(L.s.x + Q.bx * back - Q.bz * sw, L.s.y + up, L.s.z + Q.bz * back + Q.bx * sw);
    const gy = groundHeight(camera.position.x, camera.position.z) + 0.8; if (camera.position.y < gy) camera.position.y = gy;
    v.set(L.s.x + ux * 10, L.s.y + 0.4, L.s.z + uz * 10); w.copy(v).lerp(L.tg, Math.min(1, e * 1.3));
    const hz = Math.hypot(w.x - camera.position.x, w.z - camera.position.z), top = camera.position.y + hz * LOOK.tilt; if (w.y > top) w.y = top;   // never tip up so far that you leave the picture
    camera.lookAt(w);
    camera.fov = L.fov + LOOK.fov * ease(Math.min(1, k * 2.2)) * (k > 0.85 ? (1 - k) / 0.15 : 1); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if (k > 0.8) cap.style.opacity = Math.max(0, (1 - k) / 0.2);
    if (k < 1) return;
    camera.fov = L.fov; camera.updateProjectionMatrix(); cap.style.display = 'none'; S.look = null; S.last = L.p.id; modes.uiOpen = false;
  }

  const pv = new THREE.Vector3();
  return {
    list, S, look: id => look(list.find(p => p.id === id)),
    key: () => (S.near ? look(S.near) : false),
    stop() { if (S.look) { S.look.t = LOOK.sec; looking(0); } },
    get looking() { return !!S.look; },
    update(dt) {
      const hx = hero.s.x, hz = hero.s.z;
      for (const p of list) if (p.prop) { const d = Math.hypot(hx - p.propAt[0], hz - p.propAt[1]); if (!p.prop.mesh && d < LOOK.propShow) build(p); if (p.prop.mesh) p.prop.mesh.visible = d < LOOK.propShow + 20; }
      if (S.look) { looking(dt); S.near = null; return; }
      S.near = null;
      if (modes.mode !== 'walk' || modes.uiOpen || hero.s.busy) return;
      let bd = 1e9;
      for (const p of list) { const d = Math.hypot(hx - p.at[0], hz - p.at[1]); if (d < (p.r ?? LOOK.pillR) && d < bd && Math.abs(hero.s.y - groundHeight(p.at[0], p.at[1])) < LOOK.pillDY) { bd = d; S.near = p; } }
      if (S.near) ui.show('look', t('lookAt', name(S.near.id)), pv.set(hx, hero.s.y + 2.6, hz));
    },
  };
}
