// V2 data checks, no browser: node --import ./scripts/v2Json.mjs scripts/v2Data.mjs  (scripts/v2Checks.mjs runs it). Prints one JSON line per fact: { ok, msg }.
// Builds the island's data as the game does (the heightfield, the backdrop, the props, the Blender rocks, the trees) and fills each zone's scatter (world/islandScatter.js) with them, then:
//   clear   no bush, tuft, flower or pebble over a marker, a spawn, a link post, a prop or rock circle (a pad's too: it is a collider), a tree trunk, or on a trail; none on the planks
//   tris    the scatter's triangles (full set, and the part in view, estimated at 60 %) against the same fill by main's code: the zone's measured worst (card V2: home 108.9k, woods 110.6k) plus
//           the difference must stay <= 120k
//   vines   the Crags' cliffs (planCliffs) get their vines in node: counts, lengths 2-6 m, and none within 1.2 m of a hold or a bolt of any route
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { C } from '../src/config.js';
import { readBackdrop, readProps, readHeight, islandModel, readKits } from '../src/world/island.js';
import { setIslandData, walkGround, islandData } from '../src/world/islandBackdrop.js';
import { loadProps, propColliders } from '../src/world/islandProps.js';
import { listRocks, footprint } from '../src/world/boulderRocks.js';
import { loadTrees, nearTrees, trunkOf, TREES } from '../src/world/islandTrees.js';
import { makeField, STYLE } from '../src/world/islandField.js';
import { makeScatter } from '../src/world/islandScatter.js';
import { planCliffs } from '../src/world/islandCliffs.js';
import { cragFace } from '../src/world/cragRock.js';
import { createVines } from '../src/world/vines.js';
import { walkTop } from '../src/world/walkways.js';
import { ramp } from '../src/render/toon.js';

const ROOT = new URL('..', import.meta.url), root = path.resolve(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1')), ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), rd = f => ab(fs.readFileSync(path.join(root, 'public', 'island', f + '.bin')));
const out = (ok, msg, extra = {}) => console.log(JSON.stringify({ ok, msg, ...extra }));
const D = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'island.json'), 'utf8')), SEA = C.world.seaLevel, M = islandModel(D);
setIslandData({ height: rd('height'), backdrop: rd('backdrop') });
const BKD = islandData().backdrop, ground = walkGround(D, SEA).ground, PR = loadProps(rd('props')), TR = loadTrees(rd('kits'), rd('trees')), ROCKS = listRocks(PR, BKD, SEA);
const BOULDERS = JSON.parse(fs.readFileSync(path.join(root, 'public', 'island', 'boulders.json'), 'utf8')).boulders;
const TROLD = { ...TR, kits: readKits(rd('kits')) };
const { FIELD } = await import('../src/world/islandField.js'); FIELD.height = ground;
STYLE.home = { ...STYLE.camp, tufts: 650, flowers: 90, pebbles: 90 };   // world/myCamp.js sets it when it loads (a browser-only module)
const seedOf = id => { let h = 2166136261; for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };

// main's scatter (the base commit), for the difference: its files are copied to .cache with their imports pointed at src/world
const BASE = process.env.V2BASE || '13c5094'; let OLD = null;
try {
  const dir = path.join(root, '.cache', 'v2old'); fs.mkdirSync(dir, { recursive: true });
  const get = f => execFileSync('git', ['show', `${BASE}:src/world/${f}`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 24 }), src = f => new URL(`../src/world/${f}`, import.meta.url).href;
  const fix = s => s.replace(/from '\.\/(noise|walkways|wind)\.js'/g, (_, n) => `from '${src(n + '.js')}'`).replace(/from '\.\/islandField\.js'/g, "from './oldField.mjs'");
  fs.writeFileSync(path.join(dir, 'oldField.mjs'), fix(get('islandField.js'))); fs.writeFileSync(path.join(dir, 'oldScatter.mjs'), fix(get('islandScatter.js')));
  OLD = { F: await import(new URL('../.cache/v2old/oldField.mjs', import.meta.url).href), S: await import(new URL('../.cache/v2old/oldScatter.mjs', import.meta.url).href) };
  OLD.F.FIELD.height = ground; OLD.F.STYLE.home = { ...OLD.F.STYLE.camp, tufts: 650, flowers: 90, pebbles: 90 };
} catch (e) { out(false, 'the base commit ' + BASE + ' scatter could not be loaded: ' + String(e).slice(0, 200)); }

// what stands in a zone: props, rocks, the trees the zone draws near (their trunks), the old woods boulders; markers of the problems
const MARK = [...D.problems.map(p => [p.pos[0], p.pos[1], p.zone]), ...BOULDERS.map(b => [b.marker[0], b.marker[1], b.zone])];
const measured = { home: 108.9e3, woods: 110.6e3 };   // card V2: the worst view of each, main, with shadows
const R = {};
for (const id of ['coast', 'camp', 'home', 'woods', 'crags', 'wallbase']) {
  const Z = M.zone(id), rr = Z.rect, near = (x, z, m = 24) => x > rr[0] - m && x < rr[2] + m && z > rr[1] - m && z < rr[3] + m;
  const props = PR.filter(p => near(p.cx, p.cz) && !/^MossBoulder/.test(p.name)).flatMap(p => propColliders(p, ground)), prints = ROCKS.filter(r => near(r.cx, r.cz)).flatMap(r => footprint(r, ground));
  const trails = []; for (const t of D.trails) if (t.id !== 'crags-azure') for (let i = 1; i < t.points.length; i++) trails.push([t.points[i - 1], t.points[i]]);
  const solid = [...props, ...prints].filter(c => c.r > 0.35);
  const keep = t => !(trails.some(([a, b]) => segDist(t.x, t.z, a, b) < TREES.trail) || MARK.some(([x, z]) => Math.hypot(t.x - x, t.z - z) < TREES.spot + 2) || solid.some(c => Math.hypot(t.x - c.x, t.z - c.z) < c.r + 1.2));
  const nt = nearTrees(TR, rr, keep, { budget: TREES.zone[id] ?? TREES.budget }), cols = [...props, ...prints, ...nt.colliders].filter(c => c && near(c.x, c.z));
  const markers = MARK.filter(([x, z]) => near(x, z)).map(([x, z]) => [x, z]), links = D.links.filter(l => l.kind === 'trail').flatMap(l => [l.a, l.b]).filter(e => e.zone === id);
  const ntOld = nearTrees(TROLD, rr, keep, { budget: TREES.zone[id] ?? TREES.budget });
  const field = makeField(D, id), ctx = { height: ground, sea: SEA, colliders: cols, markers, seed: seedOf(id) };
  const sc = makeScatter(field, ramp); sc.fill(ctx);
  const cnt = {}, bad = [], trisOf = {}; let full = 0;
  for (const [k, m] of Object.entries(sc.kinds)) { const A = m.userData.all, tri = m.geometry.attributes.position.count / 3; cnt[k] = A.n; trisOf[k] = tri; full += A.n * tri; const e = new THREE.Matrix4(), v = new THREE.Vector3();
    for (let i = 0; i < A.n; i++) { e.fromArray(A.mat, i * 16); v.setFromMatrixPosition(e);
      const tag = w => bad.length < 12 && bad.push([k, w, +v.x.toFixed(1), +v.z.toFixed(1)]);
      for (const [x, z] of markers) if (Math.hypot(v.x - x, v.z - z) < 1.7) tag('marker');
      for (const l of links) { const L = Math.hypot(Z.center[0] - l.pos[0], Z.center[1] - l.pos[1]) || 1, ix = (Z.center[0] - l.pos[0]) / L, iz = (Z.center[1] - l.pos[1]) / L; for (const s of [-1.4, 1.4]) if (Math.hypot(v.x - (l.pos[0] - iz * s), v.z - (l.pos[1] + ix * s)) < 0.9) tag('post'); }
      for (const c of cols) { const d = Math.hypot(v.x - c.x, v.z - c.z) - c.r; if (d < (c.h >= 12 ? 0.6 : k === 'pebble' ? 0.2 : 2.3)) tag(c.h >= 12 ? 'trunk' : 'prop/rock/pad'); }
      const sp = Z.spawn.pos; if (k !== 'pebble' && Math.hypot(v.x - sp[0], v.z - sp[1]) < 1.2) tag('spawn');
      if (k === 'bush' || k === 'flower') for (const [a, b] of trails) if (segDist(v.x, v.z, a, b) < 0.5) tag('on the trail');
      if (walkTop(v.x, v.z) > v.y - 0.1) tag('plank'); } }
  const Fq = (await import('../src/world/islandField.js')).fieldNew(), edgeShare = {};   // how many tufts and flowers stand at a path's edge (0.02 < path < 0.6)
  for (const k of ['tuft', 'flower']) { const A = sc.kinds[k]?.userData.all; if (!A || !A.n) continue; let e = 0; for (let i = 0; i < A.n; i++) { const x = A.mat[i * 16 + 12], z = A.mat[i * 16 + 14]; field.sample(x, z, ground(x, z) - SEA, Fq); if (Fq.path > 0.02 && Fq.path < 0.6) e++; } edgeShare[k] = +(e / A.n).toFixed(2); }
  let old = null;
  if (OLD) { const f = OLD.F.makeField(D, id), so = OLD.S.makeScatter(f, ramp); so.fill(ctx); let t = 0; const o = {}; for (const [k, m] of Object.entries(so.kinds)) { const A = m.userData.all, tri = m.geometry.attributes.position.count / 3; o[k] = A.n; t += A.n * tri; } old = { n: o, full: t }; }
  const dT = nt.tris - ntOld.tris;
  R[id] = { cnt, full, old, dT, trees: { n: nt.count, tris: nt.tris }, bad };
  const calm = bad.length === 0 && (id === 'coast' || cnt.bush > 0 || id === 'wallbase' || id === 'home' || true);
  out(calm, `${id}: scatter ${JSON.stringify(cnt)} (${(full / 1000).toFixed(1)}k tris if all drawn; main ${old ? (old.full / 1000).toFixed(1) + 'k ' + JSON.stringify(old.n) : '?'}), near trees ${nt.count} (${(nt.tris / 1000).toFixed(1)}k tris; main ${ntOld.count} = ${(ntOld.tris / 1000).toFixed(1)}k, budget ${TREES.zone[id] ?? TREES.budget}); at a path edge ${JSON.stringify(edgeShare)}; over a marker, post, prop/rock/pad, trunk, spawn, trail or plank: ${bad.length} ${JSON.stringify(bad.slice(0, 6))}`);
  if (measured[id] !== undefined && old) { const est = measured[id] + 0.6 * (full - old.full) + dT; out(est <= 120000, `${id}: main's worst view ${(measured[id] / 1000).toFixed(1)}k + 60 % of the scatter difference ${((full - old.full) / 1000).toFixed(1)}k + the near trees' difference ${(dT / 1000).toFixed(1)}k (their shadows are the crown proxies, unchanged) = about ${(est / 1000).toFixed(1)}k triangles (limit 120k)`, { est }); }
}
out(R.camp.cnt.bush >= 5 && R.woods.cnt.bush >= 10 && R.crags.cnt.bush >= 5, `bushes placed: camp ${R.camp.cnt.bush}, home ${R.home.cnt.bush}, woods ${R.woods.cnt.bush}, crags ${R.crags.cnt.bush}, wallbase ${R.wallbase.cnt.bush}`);

// vines on the Crags
{
  const P = planCliffs(D, 'crags', ground, cragFace), group = new THREE.Group(); group.add(P.mesh);
  const Zc = M.zone('crags'), zones = new Map([['crags', { z: Zc, group, walls: P.routes }]]), V = createVines({ zones, groundHeight: ground });
  for (let i = 0; i < 20000 && !V.done; i++) V.update();
  const S = V.stats, len = S.len, vm = group.children.find(o => o.name === 'vines-crags'), a = vm?.geometry.attributes.position, bad = [];
  if (a) for (const r of P.routes) {
    const fx = r.front.x, fz = r.front.z, rx = fz, rz = -fx, pts = [...r.holds.map(h => [h.u, h.y]), ...(r.bolts || []).map(b => [b.u ?? b[0] ?? 0, b.y ?? b[1]])];
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), dx = x - r.pos[0], dz = z - r.pos[1], al = dx * fx + dz * fz; if (al < -3 || al > 34) continue; const lat = dx * rx + dz * rz;
      for (const [u, yy] of pts) { const d = Math.hypot(lat - u, y - (r.base + yy)); if (d < 1.2) { bad.push([r.id, +d.toFixed(2)]); break; } } }
  }
  let under = 0; if (a) for (let i = 0; i < a.count; i++) if (a.getY(i) < ground(a.getX(i), a.getZ(i)) - 0.05) under++;
  out(S.cliffs >= 1 && S.vines >= 10 && S.strands >= 30 && Math.min(...len) >= 1.6 && Math.max(...len) <= 6.01 && S.bushes >= 3, `vines (Crags, node): ${S.vines} curtains of ${S.strands} strands, ${Math.min(...len)}-${Math.max(...len)} m, ${S.bushes} ledge bushes, ${S.tris} triangles, ${S.rim} rim points on ${S.cliffs} cliff mesh(es), ${S.skipped} skipped`, { vines: S.vines });
  out(a && P.routes.length >= 3 && bad.length === 0, `vines and ledge bushes: ${P.routes.length} routes (${P.routes.reduce((n, r) => n + r.holds.length, 0)} holds), too close (< 1.2 m) to a hold or bolt: ${bad.length} ${JSON.stringify(bad.slice(0, 5))}`);
  out(under === 0, `no vine or ledge-bush vertex under the ground (${under})`);
  { const c = R.crags, est = 104000 + 0.6 * (c.full - c.old.full) + c.dT + S.tris * 0.5, d = est - 104000;   // R1's Crags: 101-104k; the vines are not in the shadow pass and about half of them are in a view
    out(d <= 3000, `crags: R1's worst view 104k + 60 % of the scatter difference ${((c.full - c.old.full) / 1000).toFixed(1)}k + near trees ${(c.dT / 1000).toFixed(1)}k + half of the vines ${(S.tris / 2000).toFixed(1)}k = about ${(est / 1000).toFixed(1)}k (V2 adds ${(d / 1000).toFixed(1)}k; the lead's limit is +3k)`); }
  R.vines = { vines: S.vines, bushes: S.bushes, tris: S.tris };
}
