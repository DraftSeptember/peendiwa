// genBoulder: size and lean of one boulder from its shape stream. Kinds map to the boulderGeo profile in world/boulders.js.
export const KINDS = { // angle range (deg, negative = slab)
  slab: [-12, -5], vertical: [0, 4], overhang: [10, 20], roof: [28, 38], prow: [8, 16], tufaWall: [3, 9], caveLip: [18, 28],
};
export function genBoulder(rng, kind) {
  const [a0, a1] = KINDS[kind], q = v => Math.round(v * 100) / 100;
  return { kind, w: q(rng.range(3.6, 5.4)), h: q(rng.range(3.2, 4.6)), d: q(rng.range(2.8, 3.8)), angle: q(rng.range(a0, a1)) };
}
