// O1: every drawn thing in every zone against the drawn ground (body for scripts/g7Shot.mjs: G7URL=...?debug node scripts/g7Shot.mjs 1180x820 - scripts/o1/meshes.js).
// Each mesh's triangles (world space) are split into items (islandProps splitItems); an item's base is its vertices within 0.05 m of its lowest point;
// float = the highest contact over g.ground (the walk height = what is drawn), sink = minus that. Items not on the ground (over 0.6 m up, or small and over 0.15 m up:
// a hold on a rock, a lamp on a table) are counted apart. Not measured here: the ground, the scatter and the trees (instanced: o1/props.mjs measures the trees), the rocks,
// holds and cliffs (O2), the people, the sea and sky, and the zones' Blender props ('props': one mesh of many objects, so a rope and the deck it hangs from would be one
// item here; o1/props.mjs measures them object by object, from the same data and offset).
const { splitItems } = await import('/src/world/islandProps.js'), THREE = g.THREE;
for (const f of ['loadTrain', 'loadBoards']) try { await g[f]?.(); } catch { /* not in this build */ }
try { await g.camp?.ready?.(); } catch { /* none */ }
// (O6: walkway-*: the boardwalk and the ramps of world/walkways.js stand on posts set 0.4 m into the ground or the sea bed, as Blender's pier does; scripts/o4Checks.mjs
// measures their planks against the walk height)
const SKIP = /^(props$|ground-|islandBackdrop|rock-|holds-|cliffs-|karst-|treeShadows|sea|sky|water|cloud|hero|rig|npc|nok|ring|arrow|marker|shadow|camp-grid|ghost|walkway-)/i;
const res = {}, fails = [], v = new THREE.Vector3();
for (const [id, Z] of g.zones) {
  g.goto(id); g.step(2); g.draw();
  const r = Z.z.rect, inZone = (x, z) => x > r[0] - 10 && x < r[2] + 10 && z > r[1] - 10 && z < r[3] + 10;
  g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || SKIP.test(o.name || '') || !o.geometry?.attributes?.position) return;
    let vis = true; for (let q = o; q; q = q.parent) if (!q.visible) vis = false; if (!vis) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, a = geo.attributes.position, n = Math.min(a.count, geo.drawRange.count === Infinity ? a.count : geo.drawRange.count), pos = new Float32Array(n * 3);
    if (n < 3 || n > 300000) return;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
    const key = (o.name || '?') + '<' + (o.parent?.name || '?') + '<' + (o.parent?.parent?.name || '?') + ' ' + (o.material?.name || o.material?.type || '');
    for (const it of splitItems(pos.subarray(0, Math.floor(n / 3) * 9))) {
      const cx = (it.b[0] + it.b[3]) / 2, cz = (it.b[2] + it.b[5]) / 2; if (!inZone(cx, cz)) continue;
      const w = Math.max(it.b[3] - it.b[0], it.b[5] - it.b[2]); if (w > 60) continue;
      let lo = 1e9, hi = -1e9; for (const t of it.ts) for (let k = 0; k < 9; k += 3) { const p = t * 9 + k; if (pos[p + 1] > it.b[1] + 0.05) continue; const gg = pos[p + 1] - g.ground(pos[p], pos[p + 2]); lo = Math.min(lo, gg); hi = Math.max(hi, gg); }
      const R = res[id + ':' + key] ||= { items: 0, notOnGround: 0, floatOver5cm: 0, sinkOver15cm: 0 };
      if ((w < 1.2 && lo > 0.15) || lo > 0.6) { R.notOnGround++; continue; }
      R.items++; if (hi > 0.05) { R.floatOver5cm++; fails.push(`${id} ${key} (${cx.toFixed(1)}, ${cz.toFixed(1)}) w ${w.toFixed(1)} float ${hi.toFixed(2)}`); } if (-hi > 0.15) { R.sinkOver15cm++; fails.push(`${id} ${key} (${cx.toFixed(1)}, ${cz.toFixed(1)}) w ${w.toFixed(1)} sink ${(-hi).toFixed(2)}`); }
    }
  });
}
const tot = Object.values(res).reduce((s, R) => ({ items: s.items + R.items, notOnGround: s.notOnGround + R.notOnGround, floatOver5cm: s.floatOver5cm + R.floatOver5cm, sinkOver15cm: s.sinkOver15cm + R.sinkOver15cm }), { items: 0, notOnGround: 0, floatOver5cm: 0, sinkOver15cm: 0 });
return { total: tot, meshes: res, fails: [...new Set(fails)].slice(0, 80) };
