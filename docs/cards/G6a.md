# G6a: seeded boulder and problem generator (data only)
Level: 1 (owner request 2026-12-02, new MVP items 7-9). Design: docs/DESIGN.md "Locations and map". Branch `g6a-gen`. Can start now; G6b and G6c use its output.

Own: new `src/world/gen/` (rng with string seeds, `genProblem`, `genBoulder`, name lists EN/TH), `boulderGeo` switched from `id` to `kind`, a node script `scripts/gen-check.mjs`. Do not touch walk, climb rules, UI, lens.

## Pass criteria
1. Hub looks identical: easy/mid/hard boulders given kind slab/overhang/roof produce the same vertex positions as today (script compares, max diff < 1 mm). Screenshot at 1180x820 matches by eye.
2. Determinism: `genSector('garden')`, `('shell')`, `('drip')` run twice give byte-identical JSON. Changing the names list does not change any hold position.
3. `node scripts/gen-check.mjs` over 300 seeds per sector: every problem has 9-13 holds, start pair y 1.55-1.75, top within 0.5 m of the boulder top, every move passes the reach rule, measured grade inside its band, grades inside the sector range. Reject rate printed; no seed fails after 30 tries.
4. Each sector for seed `peendiwa-1` prints 5-7 problems with names in EN and TH, grade spread covering at least 3 grades.
5. Every generated face can be raycast: all holds land on the mesh (wall.js raycast hits for 100% of holds on the 3 fixed sectors).
6. JS +6 KB gzip at most. No new packages. Build passes, no console errors.

## Log
