// R1 node checks (no browser): the Crags cliffs built from island.json exactly as the game does (world/islandCliffs.js planCliffs), against the old pillars (the same data with `shape: 'pillar'`).
// used by scripts/r1Checks.mjs; also runs alone: node scripts/r1Node.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { islandHeight, setIslandData } from '../src/world/islandBackdrop.js';
import { planCliffs } from '../src/world/islandCliffs.js';
import { cragFace } from '../src/world/cragRock.js';
import { setBounds, resolve } from '../src/world/colliders.js';
import { stream } from '../src/world/gen/rng.js';
import { C } from '../src/config.js';

const D = JSON.parse(fs.readFileSync(new URL('../src/data/island.json', import.meta.url), 'utf8'));
const bin = f => { const b = fs.readFileSync(new URL(`../public/island/${f}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
setIslandData({ height: bin('height'), backdrop: bin('backdrop') }); setBounds((x, z) => [x, z]);
const ground = (x, z) => islandHeight(D, x, z) + C.world.seaLevel, RAD = Math.PI / 180, HR = C.walk.radius;
const hashOf = g => { let h = 0; const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 7) h = (h * 31 + Math.round(a[i] * 1000)) | 0; return h; };

// is the point (x, y, z) inside the rock? parity of the faces above it on the vertical line (the cliffs are closed above the ground)
export function occupancy(geo, from = 0, to = geo.userData.bodyTris ?? geo.index.count / 3) {
  const P = geo.attributes.position.array, I = geo.index.array.subarray(from * 3, to * 3), cell = 2, bins = new Map(), key = (i, j) => i * 100003 + j;
  for (let t = 0; t < I.length; t += 3) {
    const v = [0, 1, 2].map(k => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]]), x0 = Math.min(v[0][0], v[1][0], v[2][0]), x1 = Math.max(v[0][0], v[1][0], v[2][0]), z0 = Math.min(v[0][2], v[1][2], v[2][2]), z1 = Math.max(v[0][2], v[1][2], v[2][2]);
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const k = key(i, j); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(v); }
  }
  return (x, y, z) => {
    x += 1.3e-4; z += 0.9e-4; let n = 0;
    for (const [a, b, c] of bins.get(key(Math.floor(x / cell), Math.floor(z / cell))) || []) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue;
      const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, l3 = 1 - l1 - l2;
      if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      if (l1 * a[1] + l2 * b[1] + l3 * c[1] > y) n++;
    }
    return n % 2 === 1;
  };
}

export function nodeChecks(ok, say = console.log) {
  const R = {};
  const old = structuredClone(D); for (const c of old.cliffs) if (c.zone === 'crags') c.shape = 'pillar';
  const before = planCliffs(old, 'crags', ground, cragFace);
  // build time: the first build in a cold process (the slowest one) and the best of three
  const t = []; let P; for (let i = 0; i < 3; i++) { const t0 = performance.now(); P = planCliffs(D, 'crags', ground, cragFace); t.push(performance.now() - t0); }
  R.buildMsCold = Math.round(t[0]); R.buildMsBest = Math.round(Math.min(...t));
  const P2 = planCliffs(D, 'crags', ground, cragFace);
  R.tris = P.rock.map(p => ({ id: p.deg, tris: p.g.index.count / 3, before: before.rock.find(q => q.deg === p.deg).g.index.count / 3, ...p.g.userData }));
  ok(R.tris.every(r => r.tris <= 3000), `each cliff <= 3000 tris: ${R.tris.map(r => `${r.id} ${r.tris} (was ${r.before}; ${r.bands} strata bands, ${r.roofs} roof block(s), ${r.chunks} rockfall blocks)`).join(' · ')}`);
  ok(R.buildMsBest <= 150, `the cliffs and the lead routes built in ${R.buildMsBest} ms (the first, cold, build ${R.buildMsCold} ms; limit 150)`);
  ok(P.rock.every((p, i) => hashOf(p.g) === hashOf(P2.rock[i].g)), 'the same seed gives the same rock (two builds, identical)');

  // the routes: heights and grades as before, the rock under every one of them continuous and not too steep
  const rows = [];
  for (const r of P.routes) {
    const b = before.routes.find(q => q.id === r.id), f = P.faces.find(q => q.routes.includes(r)); let holes = 0, worst = 0, steepest = 0;
    for (let u = -1.8; u <= 1.81; u += 0.2) for (let y = 0.2; y <= r.anchor[1]; y += 0.2) {
      const z0 = f.Z(u, y); if (z0 < -98) { holes++; continue; }
      const z2 = f.Z(u, y + 2); if (z2 > -98) { worst = Math.max(worst, z2 - z0); steepest = Math.min(steepest, z2 - z0); }
    }
    rows.push({ id: r.id, h: r.h, was: b.h, angle: r.angle, angleWas: b.angle, grade: r.grade, gradeWas: b.grade, bolts: r.bolts.length, boltsWas: b.bolts.length, holes, overhang2m: +worst.toFixed(2), dies: +steepest.toFixed(2) });
  }
  R.routes = rows;
  ok(rows.length === 5 && rows.every(r => Math.abs(r.h / r.was - 1) <= 0.1 && r.grade === r.gradeWas && r.bolts === r.boltsWas), `routes c1..c5 keep height (+-10%), grade and bolts: ${rows.map(r => `${r.id} ${r.h} m (was ${r.was}) ${r.grade.split(' ')[0]} ${r.bolts} bolts, rock lean ${r.angle} deg (was ${r.angleWas})`).join(' · ')}`);
  ok(rows.every(r => r.holes === 0), `the rock under every route is there from the foot to the anchor (no holes in the strip: ${rows.map(r => r.id + ' ' + r.holes).join(', ')})`);
  ok(rows.every(r => r.overhang2m <= 1.1 && r.dies >= -1.1), `no roof or blind step in a route's strip: the most the rock comes out / goes in over 2 m of climbing: ${rows.map(r => `${r.id} +${r.overhang2m}/${r.dies}`).join(' ')} m`);
  // the stand: the marker and the sign are free to walk to
  const clear = P.routes.map(r => { const [x, z] = resolve(r.marker.x, r.marker.z, HR, P.colliders); return Math.hypot(x - r.marker.x, z - r.marker.z); });
  ok(clear.every(d => d < 0.02), `every route's marker is open ground (a hero of radius ${HR} m stands on it unpushed: ${clear.map(d => d.toFixed(2)).join(' ')})`);

  // walking: the rock at hero height is solid, and nothing invisible is in the way
  const occ = P.rock.flatMap(p => [occupancy(p.g), occupancy(p.g, p.g.userData.talusFrom, p.g.userData.talusFrom + p.g.userData.talus)]), inside = (x, y, z) => occ.some(f => f(x, y, z)), HY = [0.5, 1.0, 1.6], solid = (x, z) => { const g = ground(x, z); return HY.some(h => inside(x, g + h, z)); };
  const rng = stream('r1', 'walk'); let clipped = 0, walked = 0, pushedAtMost = 0;
  const hit = [];
  for (const p of P.rock) {
    for (let n = 0; n < 90; n++) {   // walk straight at the cliff from 5..15 m out, 3 m/s-ish steps of 0.1 m: never in the rock
      const a = rng() * Math.PI * 2, d = 5 + 10 * rng(); let x = p.x + Math.cos(a) * (p.rad + d), z = p.z + Math.sin(a) * (p.rad + d); const tx = p.x + (rng() - 0.5) * p.rad, tz = p.z + (rng() - 0.5) * p.rad;
      if (solid(x, z) || resolve(x, z, HR, P.colliders).some((v, i) => Math.abs(v - [x, z][i]) > 0.01)) continue;   // a start inside another cliff, or in its collision circles, is not a walk
      for (let s = 0; s < 260; s++) { const dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz) || 1; [x, z] = resolve(x + dx / l * 0.1, z + dz / l * 0.1, HR, P.colliders); walked++; if (solid(x, z)) { clipped++; if (hit.length < 3) hit.push([p.deg, +x.toFixed(2), +z.toFixed(2)]); break; } }
    }
  }
  ok(clipped === 0, `walking straight at the cliffs from every side (${walked} steps, 360 walks): never inside the rock${clipped ? ' · ' + clipped + ' went in: ' + JSON.stringify(hit) : ''}`);
  // the base: every point of open ground 1.2 .. 1.7 m from the rock (a 0.25 m grid round each cliff): nothing pushes the hero, nothing invisible stands there
  let stuck = 0, loops = 0; const bad = [];
  for (const p of P.rock) {
    const x0 = p.x - p.rad * 1.9, z0 = p.z - p.rad * 1.9, n = Math.ceil(p.rad * 3.8 / 0.25), S = new Uint8Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) S[i * n + j] = solid(x0 + i * 0.25, z0 + j * 0.25) ? 1 : 0;
    const near = (i, j, r) => { const k = Math.ceil(r / 0.25); for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) { if (Math.hypot(a, b) * 0.25 > r) continue; const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < n && v < n && S[u * n + v]) return true; } return false; };
    for (let i = 4; i < n - 4; i += 2) for (let j = 4; j < n - 4; j += 2) {
      if (S[i * n + j] || near(i, j, 1.2) || !near(i, j, 1.7)) continue;
      const x = x0 + i * 0.25, z = z0 + j * 0.25, [qx, qz] = resolve(x, z, HR, P.colliders); loops++;
      if (Math.hypot(qx - x, qz - z) > 0.02) { stuck++; if (bad.length < 3) bad.push([p.deg, +x.toFixed(1), +z.toFixed(1), +Math.hypot(qx - x, qz - z).toFixed(2)]); }
    }
  }
  ok(loops > 300 && stuck <= loops * 0.02, `the base: ${loops} points of open ground 1.2-1.7 m from the rock: ${stuck} pushed by a collider (limit 2%)${stuck ? ' ' + JSON.stringify(bad) : ''}`);
  R.walk = { walked, clipped, loops, stuck };
  return { R, P, before };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  const { R } = nodeChecks(ok); console.log(JSON.stringify(R)); console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
}
