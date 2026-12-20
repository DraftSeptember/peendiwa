// HM1 (owner 2026-12-20: "hook it into the game"): the player's figure drawn as the owner's rigged model (public/hero/mainchar.glb, 5k tris, 21 bones) instead of the
// ellipsoid figure of rig.js. Nothing about play changes: the walk animator and the climb solver still output the 15 joints of a pose; each frame every bone is put
// straight onto them (its head on one joint, its length along the next: a limb stretches to the game's arm and leg lengths, its thickness is the model's x HM.scale).
// Skinned here on the CPU (5k vertices, 4 bones each) into a plain Mesh: GLTFLoader + SkinnedMesh pulled ~9 KB gzip of three into the start chunk (JS budget 320 KB).
// Each bone's transform is written straight from the pose (no parents), so a stretched thigh does not shear the shin.
// HM2 (owner 2026-12-20): this is the ONLY figure of the player (the ellipsoid figure of rig.js stays for the NPCs, the friend and the plaza only; ?hero=old is gone). islandMain imports this
// module at once and holds the loading card until `loaded` is true (the file retried twice); if it never comes the player is simply not drawn and a short message says so.
import * as THREE from 'three';
import { toon } from '../render/toon.js';
// (ik2 and HERO (char/body.js) are handed in by islandMain: a lazy chunk must not import from the start chunk, which waits for this one)

const SCALE = 1.6, HM = { wrist: 0.0609 * SCALE, path: 'hero/mainchar' };   // wrist: m back from the game's hand joint (the middle of the hand) to the model's wrist (half the hand bone)
// leaf bones have no next joint: their tail in the model (glTF space: +x model left, +y up, +z front)
const TAIL = { head: [0, 1.15, 0], hand_L: [0.31, 0.47, 0.035], hand_R: [-0.31, 0.47, 0.035] };
const NEXT = { hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head', shoulder_L: 'upperArm_L', upperArm_L: 'foreArm_L', foreArm_L: 'hand_L', shoulder_R: 'upperArm_R', upperArm_R: 'foreArm_R', foreArm_R: 'hand_R',
  thigh_L: 'shin_L', shin_L: 'foot_L', foot_L: 'toe_L', thigh_R: 'shin_R', shin_R: 'foot_R', foot_R: 'toe_R' };
// the bend axis of a straight limb, in the model's rest frame (an elbow bends the forearm forwards: upper x fore = -x; a knee bends the shin back: +x)
const BEND = { arm: new THREE.Vector3(-1, 0, 0), leg: new THREE.Vector3(1, 0, 0) };

async function fetchGlb() {
  const share = import.meta.env.MODE === 'share', r = await fetch(`${import.meta.env.BASE_URL}${HM.path}.${share ? 'txt' : 'glb'}`);   // S1: the share host refuses .glb (vite.config.js ships it as base64 .txt)
  if (!r.ok) throw new Error('hero model: ' + r.status);
  if (!share) return r.arrayBuffer();
  const s = atob(await r.text()), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}
// just what this one file needs of a GLB: one skinned primitive, its skin, the base colour image
const ARR = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function readGlb(buf) {
  const dv = new DataView(buf), jl = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bin = 20 + jl + 8;
  const view = i => { const v = j.bufferViews[i]; return new Uint8Array(buf, bin + (v.byteOffset || 0), v.byteLength); };
  const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = ARR[a.componentType], n = NUM[a.type], es = T.BYTES_PER_ELEMENT, st = v.byteStride || n * es;
    const off = bin + (v.byteOffset || 0) + (a.byteOffset || 0), out = new T(a.count * n);
    if (st === n * es && off % es === 0) out.set(new T(buf, off, a.count * n)); else for (let k = 0; k < a.count; k++) out.set(new T(buf.slice(off + k * st, off + k * st + n * es)), k * n);
    return out;
  };
  const prim = j.meshes[0].primitives[0], at = prim.attributes, skin = j.skins[0], tex = j.textures[j.materials[prim.material ?? 0].pbrMetallicRoughness.baseColorTexture.index];
  const img = j.images[tex.extensions?.EXT_texture_webp?.source ?? tex.source];
  return { pos: acc(at.POSITION), nrm: acc(at.NORMAL), uv: acc(at.TEXCOORD_0), jnt: acc(at.JOINTS_0), wgt: acc(at.WEIGHTS_0), idx: acc(prim.indices),
    names: skin.joints.map(i => j.nodes[i].name), ibm: acc(skin.inverseBindMatrices), image: new Blob([view(img.bufferView)], { type: img.mimeType }) };
}

function sorry() {
  if (typeof document === 'undefined') return;
  const d = document.createElement('div'); d.textContent = 'Your climber did not load. Reload the page. · ตัวละครโหลดไม่สำเร็จ ลองโหลดหน้าใหม่';
  Object.assign(d.style, { position: 'fixed', left: '50%', top: '14px', transform: 'translateX(-50%)', zIndex: 60, padding: '8px 14px', borderRadius: '10px', background: '#f8f0da', color: '#26312f', font: '600 14px system-ui, sans-serif', boxShadow: '0 2px 8px #0004' });
  document.body.append(d); setTimeout(() => d.remove(), 9000);
}

export function createHeroModel(scene, HERO, ik2) {
  const api = { ready: false, mesh: null, loaded: null, draw: () => false, hide() {} };
  let G = null;   // the file: rest positions / normals, joints, weights
  const build = async () => {
    const f = readGlb(await fetchGlb()), bmp = await createImageBitmap(f.image);
    const map = new THREE.Texture(bmp); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
    // the game's toon look on the model's colour texture (the file's PBR material would need the shader programs vite.config.js cuts)
    const base = toon('#ffffff'), m = base.clone();
    m.onBeforeCompile = base.onBeforeCompile; m.customProgramCacheKey = () => base.customProgramCacheKey() + '-hm'; m.map = map;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(f.pos.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(f.nrm.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(f.uv, 2)); geo.setIndex(new THREE.BufferAttribute(f.idx, 1));
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = 'hero-model'; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = false;
    const B = {}, list = f.names.map((name, i) => {
      const rest = new THREE.Matrix4().fromArray(f.ibm, i * 16).invert();
      return (B[name] = { name, head: new THREE.Vector3().setFromMatrixPosition(rest), W: new THREE.Matrix4(), Nm: new THREE.Matrix3() });
    });
    for (const k in B) { const e = B[k]; e.tail = NEXT[k] ? B[NEXT[k]].head.clone() : TAIL[k] ? new THREE.Vector3(...TAIL[k]) : null; e.len = e.tail ? e.tail.distanceTo(e.head) : 0; }
    G = { f, list }; finish(B);
    scene.add(mesh); api.mesh = mesh; api.ready = true;
  };
  // HM2: a failed fetch / decode is tried again (twice, a little later each time); then one short message and no figure (never the old one)
  const tried = async n => { try { await build(); return true; } catch (e) { console.warn('hero model', n, e); if (n >= 2) return false; await new Promise(r => setTimeout(r, 600 * (n + 1))); return tried(n + 1); } };
  api.loaded = tried(0).then(ok => { if (!ok) sorry(); return ok; });

  // CPU skinning: every vertex = sum of weight x (its bone's W) x rest; normals by each bone's normal matrix (a stretched limb is scaled along itself only)
  function skin() {
    const { f, list } = G, P = api.mesh.geometry.attributes.position, N = api.mesh.geometry.attributes.normal, po = P.array, no = N.array, n = f.pos.length / 3;
    const E = list.map(b => b.W.elements), M = list.map(b => b.Nm.getNormalMatrix(b.W).elements);
    for (let v = 0; v < n; v++) {
      const i3 = v * 3, x = f.pos[i3], y = f.pos[i3 + 1], z = f.pos[i3 + 2], nx = f.nrm[i3], ny = f.nrm[i3 + 1], nz = f.nrm[i3 + 2];
      let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0;
      for (let k = 0; k < 4; k++) {
        const w = f.wgt[v * 4 + k]; if (w === 0) continue;
        const b = f.jnt[v * 4 + k], e = E[b], m = M[b];
        px += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); py += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); pz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
        qx += w * (m[0] * nx + m[3] * ny + m[6] * nz); qy += w * (m[1] * nx + m[4] * ny + m[7] * nz); qz += w * (m[2] * nx + m[5] * ny + m[8] * nz);
      }
      const l = Math.hypot(qx, qy, qz) || 1;
      po[i3] = px; po[i3 + 1] = py; po[i3 + 2] = pz; no[i3] = qx / l; no[i3 + 1] = qy / l; no[i3 + 2] = qz / l;
    }
    P.needsUpdate = true; N.needsUpdate = true;
  }

  // ---- posing ----
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), R0 = new THREE.Matrix4(), R1 = new THREE.Matrix4(), S = new THREE.Matrix4(), T = new THREE.Matrix4();
  const side = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), mx = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), t0 = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3();
  const frame = (out, y, xHint, o) => {   // rotation with +y along y, +x as near xHint as it can be
    Y.copy(y).normalize(); X.copy(xHint).addScaledVector(Y, -xHint.dot(Y));
    if (X.lengthSq() < 1e-8) X.copy(o).addScaledVector(Y, -o.dot(Y)); X.normalize(); Z.crossVectors(X, Y);
    return out.makeBasis(X, Y, Z);
  };
  let B = null;
  function finish(bones) {
    B = bones;
    // each bone's rest frame (+y along the bone, +x the model's +x or, on a limb, the side its joint bends to)
    for (const k in B) {
      const e = B[k]; if (!e.tail) continue;
      const limb = /Arm|hand/.test(k) ? BEND.arm : /thigh|shin/.test(k) ? BEND.leg : t0.set(1, 0, 0);
      e.R = frame(new THREE.Matrix4(), t1.subVectors(e.tail, e.head), limb, t2.set(0, 0, 1));
    }
  }
  // one bone: rest head -> world point p, rest direction -> dir (length len: stretched along the bone, thickness s), +x towards xh
  function put(k, p, dir, len, xh, s) {
    const e = B[k]; frame(R1, dir, xh, fwd);
    S.makeScale(s, s, s);   // (HM2: never stretched; `len` is not used any more)
    T.makeTranslation(-e.head.x, -e.head.y, -e.head.z);
    R0.copy(e.R).transpose();
    e.W.makeTranslation(p.x, p.y, p.z).multiply(R1).multiply(S).multiply(R0).multiply(T);
  }
  // a bone that keeps its rest shape, turned with the body (feet, toes): rest frame -> body frame
  const Rb = new THREE.Matrix4();
  function rigid(k, p, s) {
    const e = B[k]; S.makeScale(s, s, s); T.makeTranslation(-e.head.x, -e.head.y, -e.head.z);
    e.W.makeTranslation(p.x, p.y, p.z).multiply(Rb).multiply(S).multiply(T);
  }
  // the axis a limb bends about: across the plane of its two bones, or (straight) the body's own
  function bendAxis(out, u, l, fallback) {
    out.crossVectors(u, l); const w = Math.min(1, Math.max(0, (out.length() / (u.length() * l.length() + 1e-9) - 0.03) / 0.2));
    if (out.lengthSq() > 1e-10) out.normalize(); return out.multiplyScalar(w).addScaledVector(fallback, 1 - w);
  }

  // HM2 (owner: "the model uses the old figure's rig"): each bone keeps the model's own length (x SCALE, never stretched); a bone is only TURNED to point the way the game's pose says. The player's
  // pose is made with the model's limb lengths (char/body.js HERO: walk.js, climb/ik.js, lead.js, rappel.js), so the hands and feet land on the holds and the ground. For a pose made with the old
  // lengths (a figure standing in for you at the belay, in the boat, sitting) the arms and legs are solved again here with the model's bones, aimed at the same hand and foot points
  // (a limb that cannot reach stops straight); a standing figure (not climbing: no `o`) is lowered as much as its legs fall short, so its feet stand on what it stands on.
  const DR = new THREE.Vector3(), el = new THREE.Vector3(), hp = new THREE.Vector3(), ak = new THREE.Vector3(), po = new THREE.Vector3(), mid = new THREE.Vector3(), hn = new THREE.Vector3();
  api.draw = (p, o) => {
    if (!api.ready) return false;
    const s = SCALE, climbing = !!o, gap = HERO.gap, legMax = (HERO.legU + HERO.legL) * 0.985;
    side.subVectors(p.lSh, p.rSh).normalize();   // game "l" lies on the model's right (-x): the model's +x is -side
    fwd.set(side.z, 0, -side.x).normalize(); mx.copy(side).negate();
    up.subVectors(p.neck, p.hips).normalize();
    // the drop of a standing figure
    let drop = 0;
    if (!climbing) for (const g of ['l', 'r']) {
      hp.copy(p.hips).addScaledVector(side, g === 'l' ? HERO.hipW : -HERO.hipW).addScaledVector(up, -HERO.hipDown); ak.copy(p[g + 'Foot']); ak.y += gap;
      drop = Math.max(drop, ak.distanceTo(hp) - legMax);
    }
    DR.set(0, -drop, 0);
    // torso: hips + spine share hips -> chest; chest, neck and head each point to the next joint; heads are anchored on the game's joints, lengths are the model's
    const hc = d.subVectors(p.chest, p.hips).normalize(); hp.copy(p.hips).add(DR);
    put('hips', hp, hc, 0, mx, s);
    a.copy(hp).addScaledVector(hc, B.hips.len * s); put('spine', a, hc, 0, mx, s);
    a.copy(p.chest).add(DR); c.subVectors(p.neck, p.chest).normalize(); put('chest', a, c, 0, mx, s);
    a.copy(p.neck).add(DR); c.subVectors(p.head, p.neck).normalize(); put('neck', a, c, 0, mx, s);
    a.addScaledVector(c, B.neck.len * s);
    if (o?.look) { t3.copy(o.look); t3.addScaledVector(c, -t3.dot(c)); if (t3.lengthSq() > 1e-6) t0.crossVectors(c, t3.normalize()); else t0.copy(mx); } else t0.copy(mx);   // the face turned to o.look (climbing: towards the moving hand)
    put('head', a, c, 0, t0, s);
    // body frame for the rigid parts (feet): model +x = -side, +y up, +z the way the body faces
    t1.copy(mx); t1.y = 0; if (t1.lengthSq() < 1e-6) t1.set(1, 0, 0); t1.normalize(); t2.crossVectors(t1, UP); Rb.makeBasis(t1, UP, t2);
    for (const [g, m] of [['l', 'R'], ['r', 'L']]) {   // game "l" -> model "_R"
      // arm: the clavicle from the (moved) chest to the game's shoulder, then the model's upper arm and forearm by two-bone IK to the hand, bent the way the pose's elbow is
      const sh = po.copy(p[g + 'Sh']).add(DR), hand = hn.copy(p[g + 'Hand']).add(DR);
      a.copy(B['shoulder_' + m].head).applyMatrix4(B.chest.W); c.subVectors(sh, a); put('shoulder_' + m, a, c, 0, mx, s);
      mid.addVectors(sh, hand).multiplyScalar(0.5); t1.subVectors(p[g + 'El'], mid); if (t1.lengthSq() < 1e-6) t1.copy(fwd).negate();
      ik2(sh, hand, HERO.armU, HERO.armF, t1, el);
      const u = t1.subVectors(el, sh), fh = t2.subVectors(hand, el), lf = fh.length();
      const wr = t3.copy(el).addScaledVector(fh, Math.max(0.2, 1 - HM.wrist / Math.max(lf, 1e-6)));
      bendAxis(n, u, fh, BEND.arm.clone().applyMatrix4(Rb));
      put('upperArm_' + m, sh, u, 0, n, s);
      const fw = c.subVectors(wr, el); put('foreArm_' + m, el, fw, 0, n, s);
      const hd = o?.fingers?.[g] ? a.copy(o.fingers[g]) : a.copy(fw);   // G13 feel pose: the hand flat along the fingers' way
      put('hand_' + m, wr, hd, 0, n, s);
      // leg: the hip joint of the model (HERO.hipW out from the hips, hipDown under them), knee by two-bone IK to the ankle (the game's foot point + the model's ankle height)
      const hip = a.copy(p.hips).add(DR).addScaledVector(side, g === 'l' ? HERO.hipW : -HERO.hipW).addScaledVector(up, -HERO.hipDown);
      const ank = ak.copy(p[g + 'Foot']); ank.y += gap;
      mid.addVectors(hip, ank).multiplyScalar(0.5); t3.subVectors(p[g + 'Knee'], mid); if (t3.lengthSq() < 1e-6) t3.copy(fwd);
      ik2(hip, ank, HERO.legU, HERO.legL, t3, el);
      const th = t1.subVectors(el, hip), sn = t2.subVectors(ank, el);
      bendAxis(n, th, sn, BEND.leg.clone().applyMatrix4(Rb));
      put('thigh_' + m, hip, th, 0, n, s);
      put('shin_' + m, el, sn, 0, n, s);
      rigid('foot_' + m, ank, s);
      B['toe_' + m].W.copy(B['foot_' + m].W);
    }
    skin();
    api.mesh.visible = true;
    return true;
  };
  api.hide = () => { if (api.mesh) api.mesh.visible = false; };
  return api;
}
