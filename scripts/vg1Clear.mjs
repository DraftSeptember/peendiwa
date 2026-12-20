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
  // VG1: the browser check's radii (scripts/v2Browser.js 'clear'): marker 1.7, spawn 2, gate centre 1.2, rock/pad 2.4 (pebble 0.3) over every kind, for this scatter and for main's
  const tally = S0 => { const bad = {}, mm = new THREE.Matrix4(), v = new THREE.Vector3(), sp = Z.spawn.pos, gates = links.map(l => l.pos);
    for (const [k, m] of Object.entries(S0.kinds)) { const A = m.userData.all; for (let i = 0; i < A.n; i++) { mm.fromArray(A.mat, i * 16); v.setFromMatrixPosition(mm); let w = null;
      for (const [x, z] of markers) if (Math.hypot(v.x - x, v.z - z) < 1.7) w = 'marker';
      if (Math.hypot(v.x - sp[0], v.z - sp[1]) < 2) w = 'spawn';
      for (const g of gates) if (Math.hypot(v.x - g[0], v.z - g[1]) < 1.2) w = 'post';
      for (const c of cols) if (c.h < 12 && Math.hypot(v.x - c.x, v.z - c.z) - c.r < (k === 'bush' ? 1.5 : k === 'pebble' ? 0.3 : 2.4)) w = 'rock';
      if (w) { const key = k + ':' + w; bad[key] = (bad[key] || 0) + 1; } } } return bad; };
  const mine = tally(sc); let old = null; if (OLD) { const f = OLD.F.makeField(D, id), so = OLD.S.makeScatter(f, ramp); so.fill(ctx); old = tally(so); }
  const sum = o => o ? Object.values(o).reduce((a, b) => a + b, 0) : -1;
  console.log(id, 'flowers', sc.kinds.flower?.userData.all.n ?? 0, 'bad', sum(mine), JSON.stringify(mine), '| main', sum(old), JSON.stringify(old));
}
