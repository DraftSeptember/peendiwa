// N2: the problems on Blender's rocks (src/data/islandBoulders.json, written by scripts/n2Gen.mjs). defs(data) -> boulder definitions as the climbing systems read them
// (id, holds, w, h, yaw, grade, name ...); the mesh of each is the rock itself (a hidden copy of its triangles in the face's frame: the wall raycasts it).
const TYPES = ['jug', 'pocket', 'tufa', 'pinch', 'sloper', 'crimp'];
export const holdsOf = a => a.map(([t, u, y, f], i) => ({ i, type: TYPES[t], u, y, rest: !!(f & 1), wide: !!(f & 2) }));
export function defs(data) {
  return data.boulders.map(b => ({ id: b.id, sector: b.zone, zone: b.zone, rock: b.rock, kind: b.kind, name: b.name, nameTh: b.nameTh, grade: b.grade, pos: [b.base[0], b.base[2]], baseY: b.base[1], yaw: b.yaw,
    w: b.w, h: b.h, d: 2, angle: b.angle, start: [0, 1], holds: holdsOf(b.holds), markerAt: b.marker, onRock: true }));
}
// the file as text: one problem per line
export function formatBoulders(D) {
  const one = o => JSON.stringify(o).replace(/,(?=["{[\-\d])/g, ', ').replace(/":/g, '": ');
  return `{ "version": ${D.version}, "seed": ${JSON.stringify(D.seed)}, "boulders": [\n${D.boulders.map(b => '  ' + one(b)).join(',\n')}\n] }\n`;
}
