// G-I3b2: the rowboat at Azure. A graybox hull (one vertex-coloured mesh) and two oars that float on the sea: a slow bob and roll, a gentle drift at the spectator spot, and the way it
// rows: from the mooring (the water off the ledge's south tip) round the ledge's end to the spot (config.js dws.boat) and back. Pure scene: climb/dws.js decides when it goes.
// It is always there (no captain until G-I3c): the pill "Take the boat" works every time.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from '../render/toon.js';
import { C } from '../config.js';
import { damp } from '../core/ease.js';

const SEA = C.world.seaLevel, B = C.dws.boat, F = new THREE.Vector3(), sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
function hullGeo() {
  const L = B.len, W = B.wid, s = new THREE.Shape(); s.moveTo(-W / 2, -L / 2); s.lineTo(W / 2, -L / 2); s.quadraticCurveTo(W / 2 + 0.05, 0.2, 0, L / 2 + 0.25); s.quadraticCurveTo(-W / 2 - 0.05, 0.2, -W / 2, -L / 2);
  const hull = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: false }).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, -0.1, 0);   // the plan shape lies on the XZ plane, 0.55 tall; the bow points +z (rotateX turns the plan's +y to -z, so it is turned round)
  const inner = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }).rotateX(-Math.PI / 2).rotateY(Math.PI).scale(0.8, 1, 0.84).translate(0, 0.3, 0.02);   // the floor boards, inside the rim
  const seat = new THREE.BoxGeometry(W * 0.84, 0.07, 0.34).translate(0, 0.42, -0.35), seat2 = new THREE.BoxGeometry(W * 0.7, 0.07, 0.3).translate(0, 0.42, 0.85);
  const rim = new THREE.BoxGeometry(W + 0.04, 0.07, 0.1).translate(0, 0.46, -L / 2 + 0.03);
  return mergeGeometries([paint(hull, '#c4713c'), paint(inner, '#d8b98a'), paint(seat, '#e3c996'), paint(seat2, '#e3c996'), paint(rim, '#2fa3a0')]);
}
function oarGeo() { return mergeGeometries([paint(new THREE.BoxGeometry(0.06, 0.06, 1.9).translate(0, 0, 0.4), '#8a6f55'), paint(new THREE.BoxGeometry(0.2, 0.04, 0.5).translate(0, 0, 1.45), '#d8b98a')]); }

export function createBoat() {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body); group.name = 'rowboat';
  const hull = new THREE.Mesh(hullGeo(), toon('vc', { cloth: 'wood' })); hull.castShadow = hull.receiveShadow = true; body.add(hull);
  const oars = [-1, 1].map(sd => { const o = new THREE.Group(), m = new THREE.Mesh(oarGeo(), toon('vc', { cloth: 'wood' })); m.castShadow = true; o.add(m); o.position.set(sd * (B.wid / 2 + 0.02), 0.6, -0.2); body.add(o); return { o, sd }; });
  // the way out: the mooring, round the ledge's tip, the spot (a polyline with its running lengths)
  const way = [B.moor, ...B.via, B.spot].map(([x, z]) => new THREE.Vector3(x, 0, z)), len = [0]; for (let i = 1; i < way.length; i++) len.push(len[i - 1] + way[i].distanceTo(way[i - 1]));
  const total = len.at(-1), S = { at: 0, to: 0, dir: 0, t: 0, x: B.moor[0], z: B.moor[1], yaw: Math.PI, state: 'moored', roll: 0, oar: 0, drift: 0 };   // at: metres along the way; dir +1 out, -1 back
  const along = d => { let i = 1; while (i < len.length - 1 && len[i] < d) i++; const k = (d - len[i - 1]) / (len[i] - len[i - 1] || 1); return { p: F.lerpVectors(way[i - 1], way[i], Math.min(1, Math.max(0, k))), a: Math.atan2(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z) }; };
  const turn = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
  S.yaw = Math.atan2(way[1].x - way[0].x, way[1].z - way[0].z) + Math.PI;   // moored: stern out (it will turn as it leaves)
  function row(where) { if (where === 'spot' && (S.state === 'moored' || S.state === 'back')) { S.state = 'out'; S.dir = 1; } else if (where === 'moor' && (S.state === 'spot' || S.state === 'out')) { S.state = 'back'; S.dir = -1; } S.speed = 0; }
  function update(dt, t) {
    S.t = t;
    if (S.state === 'out' || S.state === 'back') {
      const target = S.dir > 0 ? total : 0, left = Math.abs(target - S.at), v = B.speed * Math.min(1, 0.25 + Math.min(S.at, total - S.at) / 4, 0.25 + left / 4);   // eases in and out
      S.at += Math.sign(target - S.at) * Math.min(left, v * dt); S.oar += dt * v * 1.6;
      const { p, a } = along(S.at), heading = S.dir > 0 ? a : a + Math.PI;   // rowing out the bow is the way it goes; coming back it rows stern first (the rower faces the stern)
      S.x = p.x; S.z = p.z; S.yaw = turn(S.yaw, heading, damp(3, dt));
      if (left < 1e-3) { if (S.dir > 0) { S.state = 'spot'; S.drift = 0; } else { S.state = 'moored'; S.yaw = turn(S.yaw, Math.atan2(way[1].x - way[0].x, way[1].z - way[0].z) + Math.PI, 1); } }
    } else if (S.state === 'spot') {   // a slow drift: a lazy figure of eight round the spot, the bow kept towards the cliffs
      S.drift += dt; const [A, T] = B.drift, k = S.drift * Math.PI * 2 / T, ramp = sstep(S.drift / 3);
      S.x = B.spot[0] + Math.sin(k) * A * 0.7 * ramp; S.z = B.spot[1] + Math.sin(k * 2) * A * 0.45 * ramp; S.yaw = turn(S.yaw, B.face + Math.sin(k * 0.8) * 0.08, damp(2, dt));
    }
    const moving = S.state === 'out' || S.state === 'back', bob = Math.sin(t * 1.7) * 0.035, roll = Math.sin(t * 1.3 + 1) * 0.03 + (moving ? Math.sin(S.oar * 2) * 0.012 : 0);
    group.position.set(S.x, SEA + 0.04 + bob, S.z); group.rotation.y = S.yaw; body.rotation.z = roll; body.rotation.x = Math.sin(t * 1.1) * 0.012;
    for (const { o, sd } of oars) { const stroke = moving ? Math.sin(S.oar * 2 + (sd > 0 ? 0 : 0.35)) : 0; o.rotation.y = sd * (0.75 + stroke * 0.42); o.rotation.x = moving ? 0.06 - Math.cos(S.oar * 2) * 0.1 : 0.12; }
  }
  update(0, 0);
  // where the rower stands: the aft seat, deck height; forward = the way the bow points
  const seat = (out = new THREE.Vector3()) => { const s = Math.sin(S.yaw), c = Math.cos(S.yaw); return out.set(S.x - s * 0.35, SEA + B.deck + 0.04 + Math.sin(S.t * 1.7) * 0.035, S.z - c * 0.35); };
  return { group, S, row, update, seat, get state() { return S.state; }, get yaw() { return S.yaw; }, get moored() { return S.state === 'moored'; }, get out() { return S.state === 'spot'; }, way, total };
}

// O5: the kayak you paddle yourself (world/paddle.js drives it). A sit-on-top kayak, bow +z, 3.6 m: one vertex-coloured mesh (hull, deck stripe, seat, the
// foot well), and the double paddle as its own mesh (it is turned in the hands each frame). Two kayaks at most are in the scene (the pier's, Azure's): 2 meshes, 2 shadows.
export const KAYAK = { len: 3.6, wid: 0.78, seat: -0.25, deck: 0.2, paddle: 2.2 };
export function kayakGeo() {
  const L = KAYAK.len, W = KAYAK.wid, s = new THREE.Shape(); s.moveTo(0, -L / 2); s.quadraticCurveTo(W * 0.62, -L * 0.22, W / 2, 0); s.quadraticCurveTo(W * 0.5, L * 0.28, 0, L / 2); s.quadraticCurveTo(-W * 0.5, L * 0.28, -W / 2, 0); s.quadraticCurveTo(-W * 0.62, -L * 0.22, 0, -L / 2);
  const shape = (d, y, sx = 1, sz = 1) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2).rotateY(Math.PI).scale(sx, 1, sz).translate(0, y, 0);
  const hull = shape(0.32, -0.14), stripe = shape(0.04, 0.17, 1.03, 1.01), well = shape(0.03, 0.19, 0.62, 0.5).translate(0, 0, KAYAK.seat + 0.55);
  const seat = new THREE.BoxGeometry(0.46, 0.08, 0.5).translate(0, 0.22, KAYAK.seat), back = new THREE.BoxGeometry(0.44, 0.26, 0.07).translate(0, 0.33, KAYAK.seat - 0.27);
  const hatch = new THREE.CylinderGeometry(0.15, 0.15, 0.05, 10).translate(0, 0.2, -1.05);
  return mergeGeometries([paint(hull, '#e2763a'), paint(stripe, '#f4ecd8'), paint(well, '#c4713c'), paint(seat, '#2fa3a0'), paint(back, '#2fa3a0'), paint(hatch, '#26312f')]);
}
export function paddleGeo() {   // along +x, centred: the shaft and two blades (feathered a little)
  const P = KAYAK.paddle;
  return mergeGeometries([paint(new THREE.CylinderGeometry(0.022, 0.022, P - 0.3, 6).rotateZ(Math.PI / 2), '#8a6f55'),
    paint(new THREE.BoxGeometry(0.42, 0.02, 0.17).translate(P / 2 - 0.12, 0, 0), '#f2b441'), paint(new THREE.BoxGeometry(0.42, 0.02, 0.17).rotateX(0.5).translate(-P / 2 + 0.12, 0, 0), '#f2b441')]);
}
