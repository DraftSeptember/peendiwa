// B1 browser case: on high ground (over 8 m) the walk camera must not end up inside a solid thing. The hero stands with each collider behind him, 3.2 m out, in eight
// directions; the camera is snapped there and counted as inside when its lens is within a collider's circle and under its solid top (h over the ground there; 1.5 for
// the low things with h <= 2, see world/colliders.js blockedAt). Spots with no room even at the shortest boom are skipped. Run by scripts/b1Checks.mjs.
const { colliders } = await import('/src/world/colliders.js');
const { C } = await import('/src/config.js');
await g.loadPitch?.(); await g.loadHike?.(); await g.loadBoards?.(); await g.loadTrain?.();
for (const z of g.zones.keys()) { g.goto(z); g.step(2); g.flushExtras(true); g.step(2); }
const gh = g.groundHeight, D = Math.hypot(C.cam.dist, C.cam.up - 1.25), cols = colliders.filter(c => c.h > 1);
const top = c => gh(c.x, c.z) + (c.h <= 2 ? 1.5 : c.h), over = (c, x, z, pad) => Math.hypot(x - c.x, z - c.z) < c.r + pad;
const seen = new Set(); let samples = 0, inside = 0; const ex = [];
for (const c of cols) {
  const key = Math.round(c.x / 3) + ',' + Math.round(c.z / 3); if (seen.has(key)) continue; seen.add(key);
  const gy = gh(c.x, c.z); if (gy <= 8) continue;
  for (let k = 0; k < 8; k++) {
    const yaw = k * Math.PI / 4, x = c.x + Math.sin(yaw) * (c.r + 3.2), z = c.z + Math.cos(yaw) * (c.r + 3.2);
    g.teleport(x, z, yaw); if (Math.hypot(g.state.x - x, g.state.z - z) > 0.3 || Math.abs(g.state.y - gy) > 3) continue;   // not a place to stand
    const back = 0.4 * C.cam.dist, mx = g.state.x - Math.sin(yaw) * back, mz = g.state.z - Math.cos(yaw) * back, my = g.state.y + 1.25 + 0.4 * (C.cam.up - 1.25);
    if (cols.some(o => over(o, mx, mz, 0.7) && my < top(o) + 0.2)) continue;   // no room at the shortest boom
    g.cam.st.yaw = yaw; g.cam.st.pitch = 0; g.cam.update(1, g.hero, 0); samples++;
    const p = g.camera.position, o = cols.find(q => over(q, p.x, p.z, 0) && p.y < top(q));
    if (o) { inside++; if (ex.length < 5) ex.push({ at: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], ground: +gh(o.x, o.z).toFixed(1), h: +o.h.toFixed(1), boom: +(Math.hypot(p.x - g.state.x, p.z - g.state.z) / D).toFixed(2) }); }
  }
}
// your back to the plaza boulder (low ground, but no room at the shortest boom): the camera looks over it from outside
g.goto('camp'); g.step(3);
const yaw = Math.PI / 4; g.teleport(-6.2, 164.1, yaw); g.cam.st.yaw = yaw; g.cam.st.pitch = 0; g.step(5); g.cam.st.yaw = yaw; g.cam.update(1, g.hero, 0);
const q = g.camera.position, rock = cols.filter(c => c.n12 === 'boulder');
return { samples, inside, ex, plaza: { rocks: rock.length, inRock: rock.some(c => over(c, q.x, q.z, 0) && q.y < top(c)), up: +(q.y - g.state.y).toFixed(2) } };
