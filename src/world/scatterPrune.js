// VG1: the late clean-up of the flowers (islandScatter.js cullScatter). A flower keeps 2.6 m clear of every rock, prop and pad (a collider lower than 12 m): the zone's fill sees the colliders
// that exist at its first draw; the ones added after (the camp's tent and fire, ledges, pitch boulders, a pad you put down) are met here, and the flowers within 2.6 m of one are dropped (a few per zone).
// A lazy chunk that imports nothing: the start chunk is at its size limit, and a lazy chunk that imports it back hangs the built game.
export function pruneFlowers(A, list) {
  const { mat: M, col: K } = A; let k = 0;
  for (let i = 0; i < A.n; i++) {
    const x = M[i * 16 + 12], z = M[i * 16 + 14];
    if (!list.some(c => c.h < 12 && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 2.6) ** 2)) { M.copyWithin(k * 16, i * 16, i * 16 + 16); K.copyWithin(k * 3, i * 3, i * 3 + 3); k++; }
  }
  A.n = k;
}
