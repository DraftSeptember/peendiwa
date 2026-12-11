// O6 (lead's decision 1 on O4's hand-over): the rappel hangs on the real cliff above the Azure ledge, not on a pillar of its own on the ledge with a warp across the
// island. The cliff is the island's own face there (the ground the game draws; Blender's rock columns stand either side of this line, the sea cave just south of it):
// the link crags-azure's top end (a) is the rim, its foot (b) the ledge. The wall faces +x (the sea, east) and the rope runs down the line z = b.z.
// Same shape as islandCliffs.rappelWall for climb/rappel.js: { x, z, yaw, depth(y), ledgeY, topY } (depth: where the rock is at height y along the facing, from (x, z)).
export function cliffWall(link, ground) {
  const [lx, lz] = link.b.pos, yaw = Math.PI / 2, f = [Math.sin(yaw), Math.cos(yaw)], SPAN = 18, DS = 0.05, DY = 0.25;
  const ledgeY = ground(lx, lz), rim = link.a.pos;
  // the face at height y: the first point from the foot inwards where the ground stands as high (the rope's line)
  const faceAt = y => { for (let s = 0; s <= SPAN; s += DS) if (ground(lx - f[0] * s, lz - f[1] * s) >= y) return -s; return -SPAN; };
  // the rim: the ground on the rope's line level with the link's top end (where you stand to start), the hips a little under it
  const topY = ground(rim[0], lz) - 0.3;
  const y0 = ledgeY - 1, n = Math.ceil((topY + 3 - y0) / DY) + 1, tab = new Float32Array(n);
  for (let j = 0; j < n; j++) tab[j] = faceAt(y0 + j * DY);
  // never further in going down than the rock above it (an overhang on the height field is a ledge's lip: the rope hangs clear of it)
  for (let j = n - 2; j >= 0; j--) tab[j] = Math.max(tab[j], tab[j + 1]);
  const depth = y => { const u = Math.max(0, Math.min(n - 1, (y - y0) / DY)), i = Math.min(n - 2, Math.floor(u)), k = u - i; return tab[i] + (tab[i + 1] - tab[i]) * k; };
  const back = depth(topY) - 2;   // a point in the rock, behind the rim (the checks look at the wall from where you land)
  return { mesh: null, x: lx, z: lz, yaw, depth, ledgeY, topY, rim: [rim[0], rim[1]], collider: { x: lx + f[0] * back, z: lz + f[1] * back, r: 0, h: 0 } };
}
