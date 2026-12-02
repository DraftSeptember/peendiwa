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
2026-12-02, branch `claude/g6a-gen-46452c`. Run: `node scripts/gen-check.mjs` (crit 3, 4) and `node scripts/gen-geo-check.mjs` (crit 1, 2, 5).
- 1 PASS: hub vertex diff vs pre-G6a `boulderGeo` (commit 6341f4a): max 0.000000 mm over easy/mid/hard. Hub screenshot 1180x820 (built bundle, `vite preview`) renders the same bay: camp, Nok, pads, boulders. Not a pixel diff; geometry is vertex-identical so only a by-eye check was needed. The dev server could not run its dep optimizer through the node_modules junction in this worktree, so the browser console showed 2x "504 Outdated Optimize Dep" from that attempt; the page itself rendered fine.
- 2 PASS: genSector garden/shell/drip twice = byte-identical JSON (6300/5862/5587 bytes). Pushing extra words into the name lists changes names and leaves every hold, size and position unchanged (separate rng streams).
- 3 PASS: 300 seeds per sector, 0 failures (9-13 holds, start y 1.55-1.75, top within 0.5 m of top, reach rule, measured grade = target band, grade inside sector range). Reject rate (attempts rejected / attempts): garden 39.9% (1.66 tries per problem), shell 5.4% (1.06), drip 51.6% (2.07). No seed needed more than 30 tries. Grade is measured: end stamina of a 1.6 s/move simulated climb with C.climb drain, af, rest; a repair pass nudges hold types along the drain order before a try is rejected.
- 4 PASS: seed `peendiwa-1`: garden 6 problems V0-V3, shell 6 problems V0-V2, drip 5 problems V2-V5, each with EN/TH names (full list in the script output, e.g. garden-3 V0 "Lazy Papaya / มะละกอขี้เกียจ").
- 5 PASS: 189/189 holds (100%) land on the mesh via wall.js `makeWall` raycast grid, outward normals.
- 6 PASS: `npm run build` ok. JS gzip 226.79 KB before, 226.89 KB after (+0.10 KB; the gen code is not imported by main.js yet, so it is tree-shaken until G6b). No new packages.
- Notes for G6b: `genSector(id)` -> {boulders[{id,kind,pos,yaw,w,h,d,angle,grade,name,nameTh,geoSeed}], problems{id:{start,holds,grade}}}. `boulderGeo({...b, holds}, b.geoSeed)`; `makeWall` still reads `PROBLEMS[b.id]` (the check script sets that); G6b should let it take `b.holds`. Layout here is only Poisson-disc boulder spots + yaw toward a gate at (0,26) in a 56 m clearing; trails, props and the real gate are G6b. `config.js` `debug` now guards `location` so the generator runs in node.
