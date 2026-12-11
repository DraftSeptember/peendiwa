// N12: the plaza at Basecamp (island.json `plaza`): a ring of benches round an old tree on the green between the west tents, a plaza boulder with a pad, and four
// climbers who share it: they sit, chat (a word in a bubble), walk out the woods gate to the routes and come back, and lap the plaza boulder (sometimes they come off).
// Everything is built once (one merged prop mesh, colliders); the people are drawn through the shared rig (world/npcs.js makePerson, walkPath, posePerson). Lazy: world/social.js loads it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { part, propMat } from './campProps.js';
import { embed } from './footing.js';
import { makePerson, walkPath, turnPerson, posePerson } from './npcs.js';
import { makeBubble } from '../ui/bubble.js';
import { createRig } from '../char/rig.js';
import { t } from '../data/lang.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

export const PLAZA = { benchSeat: 0.46, show: 85, near: 10, talk: 18, chatEvery: [2.6, 4.2], chatSec: 2.2, climbRate: 0.32, fall: 0.4, top: 1.3, crouch: 1.6, away: 16 };
export const PEOPLE = {
  mali: { outfit: { skin: '#9a6a48', top: '#e46f61', pants: '#2d4e6b', hat: '#f4ecd8', bag: '#2fa3a0', hair: '#26312f', noHat: true }, s: 0.94 },
  tong: { outfit: { skin: '#b07a52', top: '#5f8f4e', pants: '#d8c79a', hat: '#d9683c', bag: '#f2b441', hair: '#3a2a20' }, s: 1.02 },
  ploy: { outfit: { skin: '#c48a62', top: '#f2b441', pants: '#3b4f86', hat: '#7d5aa6', bag: '#f4ecd8', hair: '#26312f', noHat: true }, s: 0.92 },
  ken: { outfit: { skin: '#7d5236', top: '#2f6f8f', pants: '#8a6f55', hat: '#e8d9a8', bag: '#d9683c', hair: '#1f1a17', brim: 1.25 }, s: 1.05 },
};
// each one's day, on a loop: [act, where, seconds]. where: bench index, a spot name, 'boulder' or 'away' (out to the routes and back)
const DAY = {
  mali: [['sit', 0, 16], ['chat', 'a', 12], ['sit', 0, 10], ['stand', 'tree', 7]],
  ken: [['chat', 'b', 12], ['sit', 1, 14], ['climb', 'boulder'], ['stand', 'd', 6]],
  tong: [['stand', 'c', 7], ['away', 'away', PLAZA.away], ['sit', 2, 12], ['chat', 'd', 10]],
  ploy: [['climb', 'boulder'], ['stand', 'e', 6], ['climb', 'boulder'], ['chat', 'c', 9]],
};

export function createPlaza({ D, scene, camera, hero, groundHeight: gh, colliders }) {
  const P = D.plaza, [cx, cz] = P.at, RAD = Math.PI / 180, R = P.r;
  const benchA = Array.from({ length: P.benches }, (_, i) => (P.rot + i * 360 / P.benches) * RAD);
  const gaps = benchA.map(a => a / RAD + 180 / P.benches);   // the ways in: between two benches
  const benches = benchA.map(a => ({ a, x: cx + Math.sin(a) * R, z: cz + Math.cos(a) * R, yaw: a + Math.PI }));   // a bench faces the tree
  const ringAt = (a, rr) => [cx + Math.sin(a * RAD) * rr, cz + Math.cos(a * RAD) * rr];
  const spots = Object.fromEntries(Object.entries(P.spots).map(([k, [a, rr]]) => [k, ringAt(a, rr)]));
  spots.tree = ringAt(P.spots.tree?.[0] ?? 200, 2.1);
  // the plaza boulder: its face looks at the tree
  const [bx, bz] = P.boulder.at, bd = Math.hypot(cx - bx, cz - bz), nx = (cx - bx) / bd, nz = (cz - bz) / bd, BW = P.boulder.w, BH = P.boulder.h, BDp = P.boulder.d;
  const face = { x: bx + nx * BDp / 2, z: bz + nz * BDp / 2, nx, nz, y: gh(bx + nx * BDp / 2, bz + nz * BDp / 2) };
  const yawB = Math.atan2(nx, nz);

  // ---- the props: one mesh
  const G = [], rot = (g, yaw) => { g.rotateY(yaw); return g; };
  for (const b of benches) {
    const y = gh(b.x, b.z), tx = Math.cos(b.a), tz = -Math.sin(b.a);   // along the bench (the ring's tangent)
    G.push(part(rot(new THREE.BoxGeometry(1.8, 0.09, 0.44), b.yaw), '#9a7650', b.x, y + PLAZA.benchSeat - 0.04, b.z));
    for (const s of [-0.7, 0.7]) G.push(part(rot(new THREE.BoxGeometry(0.12, PLAZA.benchSeat - 0.06, 0.36), b.yaw), '#6e5035', b.x + tx * s, y + (PLAZA.benchSeat - 0.06) / 2 - 0.03, b.z + tz * s));
    for (const s of [-0.5, 0.5]) colliders.push({ x: b.x + tx * s, z: b.z + tz * s, r: 0.42, h: 0.6, n12: 'bench' });
  }
  { // the old tree: a thick trunk, roots, a low crown
    const y = gh(cx, cz);
    G.push(embed(part(new THREE.CylinderGeometry(0.62, 1.05, 4.6, 8), '#74563a', cx, y + 2.2, cz), gh));   // O1b: trunk, roots and stones in the ground under each (embed: the part under it is cut away)
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; G.push(embed(part(new THREE.CylinderGeometry(0.16, 0.32, 1.9, 5), '#6e5035', cx + Math.sin(a) * 1.05, y + 0.22, cz + Math.cos(a) * 1.05, a, 1.2 * Math.cos(a), -1.2 * Math.sin(a)), gh)); }
    for (const [hex, x, yy, z, r] of [['#4f8a4a', 0, 6.4, 0, 3.1], ['#5c9a52', 2.1, 5.7, 0.9, 2.3], ['#467f44', -2.0, 5.9, -0.7, 2.4], ['#63a058', 0.4, 7.6, -1.1, 2.0], ['#4f8a4a', -0.8, 5.5, 2.0, 2.0]]) G.push(part(new THREE.IcosahedronGeometry(r, 0), hex, cx + x, y + yy, cz + z));
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; G.push(embed(part(new THREE.DodecahedronGeometry(0.22, 0), i % 2 ? '#9c978a' : '#b0aa9a', cx + Math.sin(a) * 1.75, y + 0.06, cz + Math.cos(a) * 1.75, a), gh)); }
    colliders.push({ x: cx, z: cz, r: 1.35, h: 8, n12: 'tree' });
  }
  { // the plaza boulder: a squat block, a line of coloured holds up its face, a pad in front
    const y0 = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => gh(bx + Math.cos(yawB) * u * BW / 2 + nx * v * BDp / 2, bz - Math.sin(yawB) * u * BW / 2 + nz * v * BDp / 2))) - 0.08;   // O1b: 8 cm under its lowest corner (was 25: the whole foot sank), the top where it was
    const rock = new THREE.BoxGeometry(BW, BH + 0.08, BDp, 2, 2, 1), pa = rock.attributes.position;
    for (let i = 0; i < pa.count; i++) { const ux = pa.getX(i), uy = pa.getY(i), uz = pa.getZ(i); if (uy > 0) { pa.setX(i, ux * 0.86); pa.setZ(i, uz * 0.8 - 0.06); pa.setY(i, uy + Math.sin(ux * 3.1 + uz * 2.3) * 0.12); } }
    rock.computeVertexNormals(); G.push(part(rot(rock, yawB), '#a39c8c', bx, y0 + (BH + 0.08) / 2, bz));
    const HOLD = ['#e46f61', '#f2b441', '#2fa3a0', '#7d5aa6'];
    for (let i = 0; i < 8; i++) { const u = (i % 2 ? 0.32 : -0.28) + Math.sin(i * 1.7) * 0.1, hy = face.y + 0.45 + i * 0.27, hx = face.x + Math.cos(yawB) * u + nx * 0.06, hz = face.z - Math.sin(yawB) * u + nz * 0.06; G.push(part(new THREE.IcosahedronGeometry(0.1, 0), HOLD[i % 4], hx, hy, hz, i)); }
    G.push(part(rot(new THREE.BoxGeometry(1.7, 0.14, 1.3), yawB), '#2f7f86', face.x + nx * 0.85, gh(face.x + nx * 0.85, face.z + nz * 0.85) + 0.06, face.z + nz * 0.85));
    for (const u of [-0.8, 0, 0.8]) colliders.push({ x: bx + Math.cos(yawB) * u, z: bz - Math.sin(yawB) * u, r: 1.0, h: BH, n12: 'boulder' });
    face.top = y0 + BH + 0.08 - face.y;   // the top of the block over the face's foot
  }
  const mesh = new THREE.Mesh(mergeGeometries(G), propMat()); G.forEach(g => g.dispose()); mesh.name = 'plaza'; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);

  // ---- the people
  const people = Object.keys(PEOPLE).map((id, i) => {
    const [x, z] = spots[['a', 'b', 'c', 'e'][i]] ?? spots.a, n = makePerson(id, PEOPLE[id].outfit, PEOPLE[id].s, x, z, 0, gh);
    n.bubble = makeBubble('', { seed: 300 + i }); n.bubble.el.classList.add('plazab'); n.bubble.el.dataset.who = id;
    Object.assign(n, { day: DAY[id], step: -1, left: 0, hidden: false, col: { x, z, r: 0.32, h: 2, n12: id }, sayT: 0, chatT: 1 + i, lap: 0, willFall: false, top: false, dropT: 0, log: [] });
    colliders.push(n.col); return n;
  });
  const byId = Object.fromEntries(people.map(n => [n.id, n]));
  const S = { climber: null, laps: 0, falls: 0, tops: 0, aways: 0, chats: 0, rnd: 1234 };
  const rnd = () => { S.rnd = (S.rnd * 9301 + 49297) % 233280; return S.rnd / 233280; };   // a little seeded random (checks see the same day)
  const gateIn = a => ringAt(a, R + 1.4), into = (n, to) => {   // a path from where n is to `to`, through the gap nearest the way it goes (the benches stand on the ring)
    const inside = Math.hypot(n.x - cx, n.z - cz) < R + 0.6, toIn = Math.hypot(to[0] - cx, to[1] - cz) < R + 0.6, path = [];
    if (inside !== toIn) { const ref = inside ? to : [n.x, n.z], a = Math.atan2(ref[0] - cx, ref[1] - cz) / RAD, gap = gaps.reduce((b, g) => (Math.abs(Math.atan2(Math.sin((g - a) * RAD), Math.cos((g - a) * RAD))) < Math.abs(Math.atan2(Math.sin((b - a) * RAD), Math.cos((b - a) * RAD))) ? g : b)); path.push(ringAt(gap, R - 1.2), gateIn(gap)); if (!inside) path.reverse(); }
    path.push(to); return round(path, [n.x, n.z]);
  };
  // no one walks through the old tree: a leg that passes within TREE of its trunk goes round it on an arc
  const TREE = 2.3;
  function round(path, from) {
    const out = []; let a = from;
    for (const b of path) {
      const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((cx - a[0]) * dx + (cz - a[1]) * dz) / L2));
      if (Math.hypot(a[0] + dx * k - cx, a[1] + dz * k - cz) < TREE) {
        const a0 = Math.atan2(a[0] - cx, a[1] - cz), a1 = Math.atan2(b[0] - cx, b[1] - cz), d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), n = Math.max(1, Math.ceil(Math.abs(d) / 0.6));
        for (let i = 1; i < n; i++) out.push(ringAt((a0 + d * i / n) / RAD, TREE + 0.3));
        if (n === 1) out.push(ringAt((a0 + d / 2) / RAD, TREE + 0.3));
      }
      out.push(b); a = b;
    }
    return out;
  }
  const say = (n, text, sec = PLAZA.chatSec) => { n.bubble.set(`<div class="t1">${text}</div>`); n.sayT = sec; };
  function next(n) {
    n.step = (n.step + 1) % n.day.length; const [act, where, sec] = n.day[n.step]; n.plan = { act, where, sec }; n.act = 'stand'; n.left = sec ?? 0; n.log.push(act + ':' + where); if (n.log.length > 30) n.log.shift();
    if (act === 'climb') { if (S.climber) return next(n); S.climber = n; n.path = into(n, [face.x + nx * 0.5, face.z + nz * 0.5]); n.phase2 = 'go'; return; }
    if (act === 'away') { n.path = [...into(n, P.away[0]), ...P.away.slice(1)]; n.phase2 = 'out'; return; }
    const to = act === 'sit' ? [benches[where].x + Math.sin(benches[where].a) * 0.04, benches[where].z + Math.cos(benches[where].a) * 0.04] : spots[where];
    n.path = into(n, to); n.phase2 = 'go';
  }
  const partner = n => people.find(o => o !== n && o.act === 'chat' && !o.hidden && Math.hypot(o.x - n.x, o.z - n.z) < 6);
  function climbStep(n, dt) {
    if (n.phase2 === 'go') { if (!walkPath(n, dt, gh)) return; n.phase2 = 'on'; n.act = 'climb'; n.wall = face; n.cy = 0.95; n.reach = 0; n.yaw = Math.atan2(-nx, -nz); n.lap++; S.laps++; n.top = false; n.willFall = rnd() < PLAZA.fall; n.fallAt = 1.3 + rnd() * 0.5; n.x = face.x + nx * 0.42; n.z = face.z + nz * 0.42; return; }
    if (n.phase2 === 'on') {
      const topCy = face.top - 0.45;
      if (n.top) { n.left -= dt; if (n.left <= 0) { n.phase2 = 'drop'; n.dropT = 0; } return; }
      n.cy = Math.min(topCy, n.cy + PLAZA.climbRate * dt); n.reach += dt * 2.4;
      if (n.willFall && n.cy >= n.fallAt) { n.phase2 = 'drop'; n.dropT = 0; n.fell = true; S.falls++; say(n, t('plazaOof'), 1.6); return; }
      if (n.cy >= topCy) { n.top = true; n.left = PLAZA.top; S.tops++; say(n, t('plazaTop'), 1.8); }
      return;
    }
    if (n.phase2 === 'drop') {   // off the face onto the pad, a crouch, up again
      n.dropT += dt; if (n.dropT < 0.35) { n.cy = Math.max(0.55, n.cy - dt * 7); n.x = face.x + nx * (0.42 + n.dropT * 1.2); n.z = face.z + nz * (0.42 + n.dropT * 1.2); return; }
      n.act = 'crouch'; n.y = gh(n.x, n.z); if (n.dropT < 0.35 + PLAZA.crouch) return;
      n.act = 'stand'; n.wall = null; n.fell = false; S.climber = null; next(n);
    }
  }
  function awayStep(n, dt) {
    if (n.phase2 === 'out') { if (walkPath(n, dt, gh)) { n.phase2 = 'gone'; n.hidden = true; n.left = PLAZA.away; S.aways++; } return; }
    if (n.phase2 === 'gone') { n.left -= dt; if (n.left <= 0) { n.hidden = false; n.phase2 = 'back'; n.path = [...P.away.slice(0, -1).reverse(), ...into({ x: P.away[0][0], z: P.away[0][1] }, spots.c)]; } return; }
    if (n.phase2 === 'back' && walkPath(n, dt, gh)) next(n);
  }
  function update(dt, tm) {
    const hd = Math.hypot(hero.s.x - cx, hero.s.z - cz), near = hd < PLAZA.show; mesh.visible = near;
    for (const n of people) {
      if (n.hold) { n.speed = 0; posePerson(n, tm); n.col.x = n.x; n.col.z = n.z; continue; }   // social.js holds them (a fist bump)
      if (n.step < 0) next(n);
      const pl = n.plan;
      if (pl.act === 'climb') climbStep(n, dt);
      else if (pl.act === 'away') awayStep(n, dt);
      else if (n.phase2 === 'go') { if (walkPath(n, dt, gh)) { n.phase2 = 'there'; n.act = pl.act; if (pl.act === 'sit') { const b = benches[pl.where]; n.yaw = b.yaw; } } }
      else {
        n.left -= dt; n.act = pl.act;
        if (pl.act === 'chat') { const o = partner(n), want = o ? Math.atan2(o.x - n.x, o.z - n.z) : Math.atan2(cx - n.x, cz - n.z); turnPerson(n, want, dt); }
        else if (pl.act === 'stand') turnPerson(n, hd < 6 ? Math.atan2(hero.s.x - n.x, hero.s.z - n.z) : Math.atan2(cx - n.x, cz - n.z), dt, 3);
        if ((pl.act === 'chat' || pl.act === 'sit') && (n.chatT -= dt) <= 0) { n.chatT = PLAZA.chatEvery[0] + rnd() * (PLAZA.chatEvery[1] - PLAZA.chatEvery[0]); if (pl.act === 'chat' || rnd() < 0.35) { const L = t('plazaChat'); say(n, L[Math.floor(rnd() * L.length)]); S.chats++; } }
        if (n.left <= 0) next(n);
      }
      posePerson(n, tm);
      n.col.x = n.hidden ? 999 : n.x; n.col.z = n.hidden ? 999 : n.z;
    }
  }
  const HEAD = new THREE.Vector3();
  function bubbles(dt) {   // after social.js has laid its poses
    const hd = Math.hypot(hero.s.x - cx, hero.s.z - cz);
    for (const n of people) {
      if (n.sayT > 0) n.sayT -= dt;
      const on = n.sayT > 0 && !n.hidden && hd < PLAZA.talk;
      n.bubble.show(on); if (on) { n.bubble.tick(dt); n.bubble.place(HEAD.copy(n.pose.head).add({ x: 0, y: 0.38, z: 0 }), camera); }
    }
  }
  // near the camera the people go through the shared rig (faces and all); farther off, through a coarse rig of their own (the plaza's budget: four people cost about a third)
  const far = createRig(people.length, true); far.mesh.name = 'plaza-far'; scene.add(far.mesh);
  function draw(rig) {
    far.begin(); let k = 0;
    if (Math.hypot(hero.s.x - cx, hero.s.z - cz) <= PLAZA.show) for (const n of people) if (!n.hidden) { if (camera.position.distanceTo(n.pose.chest) <= PLAZA.near) { rig.draw(n.pose, n.outfit, n.s); k++; } else far.draw(n.pose, n.outfit, n.s); }
    far.end(); return k > 0;
  }
  // debug: put someone straight into an act (checks)
  function force(id, act) { const n = byId[id], i = n.day.findIndex(d => d[0] === act); if (i < 0) return false; if (S.climber === n) S.climber = null; n.hidden = false; n.wall = null; n.hold = false; n.step = i - 1; next(n); return true; }
  return { people, byId, benches, spots, face, mesh, far, S, say, update, bubbles, draw, force, at: [cx, cz], P };
}
