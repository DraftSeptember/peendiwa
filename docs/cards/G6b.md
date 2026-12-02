# G6b: sectors, gates and scene switching
Level: 1. Design: docs/DESIGN.md "Locations and map". Branch `g6b-sectors`. Starts after G6a is merged (needs `genSector`).

Own: `src/world/` (sector builder, gates, biome prop tables, dispose), the hub karst ring gaps and signs, `main.js` wiring, save fields `sector` and `genVersion`. Climb mode must work unchanged on generated boulders. Do not touch climb rules, UI skin, lens.

## Pass criteria
1. Hub: three gaps in the karst ring (east, west along the shore, north behind Long Tail), each with a sign; everything else in the hub as before. Hub numbers within 2 draw calls and 2,000 triangles of today.
2. Walk into a gate: fade out, the sector loads, fade in at its gate. Back through its gate returns to the hub at the matching gate. 10 round trips: no growth in `renderer.info.memory` geometries/textures after the first trip, no console errors.
3. Each sector at 1180x820: clearing, own wall arc, trails from the gate to every boulder, all markers reachable on foot (walk each one via ?debug teleport-free path or by hand), no tree on a trail or marker.
4. Each sector reads as its row in the design table (screenshots, one per sector): garden green and tufa-heavy, shell sandy and low, drip roofed with no grey shade.
5. Climb every generated problem start-to-top at least once via ?debug (one tick per sector by hand, the rest scripted): holds gripable, stamina drains per the rules, fall lands on the pad, tick saves under `<sector>-<n>`.
6. Per sector <= 70 draw calls and <= 110,000 triangles (incl. shadows); first build <= 150 ms logged; JS total <= 250 KB gzip.
7. Reload in a sector: you start at that sector's gate. Old saves with only hub ticks load fine.
8. All G2-G5 pass criteria still true in the hub.

Not measurable here: iPad 60fps per sector, load time on iPad (owner looks).

## Log

Lead review (round 1, 2026-12-02, from the card log + screenshots in the branch):
- Not merged yet. Criterion 4 FAIL for drip: the whole cave reads lavender with maroon stripes on the roof, a dark teal floor and a pink trail. The design shifts only the shade side of the rock to #8f93a8; lit limestone stays cream #e9e2cf, stain #8a6f55, floor sand/dirt warm. Garden and shell pass by eye.
- Hub gate sign: the paper label looks blank at 4 m; the sector name must be readable there.
- Criterion 5: slab falls landing off the pad also happen on hub easy (G2 behaviour, not caused here) -> level 2 backlog, not this card. Hand tick per sector -> owner on a real device.
- Round 2 (new dev, rule 4): fix drip palette + gate label only. Pass = drip screenshot reads cream limestone with cool shade, label readable at 4 m, numbers in criteria 1/2/6 unchanged.
