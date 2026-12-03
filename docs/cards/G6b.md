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

2026-12-02, branch `claude/g6b-sectors-910de2`. Tested on the dev server (port 5188) in the app's browser pane at 1180x820 with `?debug`. Scripts: `node scripts/layout-check.mjs`, `gen-check.mjs`, `gen-geo-check.mjs` (all pass); browser `scripts/sectorChecks.js` (`__g6b.tour / roundTrips / budget / climbAll / fallOn`). Screenshots: `docs/cards/shots-g6b/`.

- 1 PASS: gaps east (pillars -4/5 deg), west by the shore (185/194), north behind Long Tail (86/95), each with a wooden arrow sign, flank rocks, ground ring, dirt trail and a paper name label (`hub-gate-*.jpg`). Hub camp view 63 calls / 107,324 tris before, 63 / 107,420 after (+0 / +96); marker and NPC sweeps same calls, +96 tris. New viewpoints at the gates peak at 72 calls / 112.4k (inside L3). Changes to the rest of the hub: trees that stood on a gate path moved aside (85 trees, none dropped), and the hills are lowered into a pass behind each gap.
- 2 PASS: fade 0.35 s each way. 10 round trips on foot (held W, garden/shell/drip in turn): hub `renderer.info.memory` 29 geometries / 5 textures after every trip (same as before trip 1), inside sectors 51-52 / 5, shader programs, DOM node count and colliders constant. Each return lands at the matching hub gate. No console errors on a clean load.
- 3 PASS: all 17 markers (6 garden, 6 shell, 5 drip) reached on foot along the trails and back; own karst arc and gate back in each. Trees/palms >= 5.5 m off trails and >= 3.5 m off markers (0 violations).
- 4 PASS (judged by the dev, lead/owner should look): `garden.jpg` green with tufa columns, roots, mossy rock, tree shadow dapple; `shell.jpg` bright sand, low arc, palms, tide pools, shells, sea ahead (longtail at anchor); `drip.jpg` rock roof with stalactites, violet and teal shade (#8f93a8 family), sea on the west, no grey. The near floor in drip reads as a fairly dark teal.
- 5 FAIL (two sub-points), rest passes:
  - PASS: 17/17 generated problems climbed start to top by `climbDriver` (dispatched PointerEvents, average pace), 0 retries, end stamina 24-91, tick and attempts saved under `<sector>-<n>`, Sent card shows the Thai name. Drain/rest code unchanged.
  - FAIL: "fall lands on the pad" holds on the non-slab faces tried (garden-2, shell-4, drip-3: hips rest within 0.35 m of pad centre) but not on slabs: shell-1 ends 2.7-4.6 m in front of the pad. The hub's slab (easy) does the same (1.8-3.7 m), so it is existing G2 ragdoll behaviour; not changed here (climb rules untouched). All falls stay finite, above ground, and return to walk in <= 2.2 s.
  - NOT DONE: "one tick per sector by hand". The pane tool cannot right-drag or use two fingers. One real mouse drag moved the left hand and gripped a generated hold (shell-2). Needs a person.
- 6 PASS: max over 16-yaw sweeps at gate, centre, north and every marker: garden 37 calls / 97,118 tris, shell 39 / 76,434, drip 39 / 80,340 (shadow pass included; the composite pass adds 1 call). Sampled while climbing: <= 33 calls / 87,016. First build: garden 144 ms on the very first cold run, 55-81 ms on later fresh loads; shell 52-70; drip 47-67 (logged as `[sector] <id> first build N ms`). JS 239.51 KB gzip (was 226.89, +12.6). No new packages.
- 7 PASS: reload with `sector: 'drip'` starts at the drip gate facing in. Old save with hub ticks, unknown ids and no `sector` starts in the hub, journal shows 2 of 3, and every unknown key and id is still there after visiting a sector. Unknown `sector` value starts in the hub.
- 8 PASS for what was re-run: G2 (easy/mid/hard completed, end stamina 100/68/36; two touch pointers and LMB+RMB; grips 20/20 inside, 0/20 outside; 10/10 falls, <= 2.78 s; hand contact 0.03 on all 37 slots), G3 (Nok and Daeng dialogue, Daeng quest, journal with 3 problems), G5 (shoes belt, beside pad after climb, back on belt), L3 numbers above. NOT re-run: G4 UI sweep (only pebble size 56 px seen), 390x844 portrait, the corrupt-storage matrix.
- Not measurable here: iPad 60 fps and load time.

How it works / changes outside `src/world/`:
- Plain layout data for G6c: `src/world/gen/layout.js`: `hubGates()` and `sectorLayout(id)` {outline, gate, boulders (with marker2, holds), trails, spurs, edges, arc, props}; `findProblem(id)`.
- Sector geometry is disposed on leaving and rebuilt on re-entry (only the layout data is cached for the session). The hub stays built and is hidden while away. Toon materials are the shared cache and are not disposed.
- `climb/`: walls added/removed per location; generated boulders pass `b.holds`, use a faster face grid and one merged pad mesh; the two start holds are assigned to hands left to right (generated pairs come in either order; drip-3 could not be started crossed).
- Generated boulders only (hub vertices identical): fewer segments, no buried bottom face, front crest squared up so the top hold is reachable (garden-6 top hold was out of reach before).
- Also touched: `render/toon.js` (biome palettes), journal/stamina/bubble (look up generated ids, Thai names), `core/save.js` (`sector`, `genVersion`), `data/lang.js`, `char/shoes.js`, `config.js`, `main.js`, `scripts/climbDriver.js` (finds boulders of the current location).
- Follow-ups: slab falls missing the pad (hub too); journal list of sector problems is G6c.

Lead review (round 1, 2026-12-02, from the card log + screenshots in the branch):
- Not merged yet. Criterion 4 FAIL for drip: the whole cave reads lavender with maroon stripes on the roof, a dark teal floor and a pink trail. The design shifts only the shade side of the rock to #8f93a8; lit limestone stays cream #e9e2cf, stain #8a6f55, floor sand/dirt warm. Garden and shell pass by eye.
- Hub gate sign: the paper label looks blank at 4 m; the sector name must be readable there.
- Criterion 5: slab falls landing off the pad also happen on hub easy (G2 behaviour, not caused here) -> level 2 backlog, not this card. Hand tick per sector -> owner on a real device.
- Round 2 (new dev, rule 4): fix drip palette + gate label only. Pass = drip screenshot reads cream limestone with cool shade, label readable at 4 m, numbers in criteria 1/2/6 unchanged.

### Round 2

2026-12-03, branch `claude/g6b-r2-faca35` (main merged in first). Only drip colours and the gate signs changed (`render/toon.js`, `world/sector.js`, `world/gates.js`). Measured at 1180x820 `?debug` in headless Edge (d3d11), driving `scripts/sectorChecks.js`; screenshots are full page captures (canvas + DOM).

- Drip palette PASS (by eye; lead to confirm): `drip.jpg`, same viewpoint. Sunlit limestone cream (sampled about #e9dbc0 / #e7dcbe, base #e9e2cf), stain streaks #8a6f55 on the roof lip, no maroon, shade side and roof underside violet-grey #8f93a8 / #767a9c with teal sea light on the west side, stalactites and roof kept. Floor is sand with a darker tone under the roof, trail normal dirt. The green ground that covered the clearing south of the cave is now sand (green only beyond the rim; trees and ferns stay). Cast shadows on the sand read muted taupe. Cause of the lavender cast was the ambient light (#c3bdff 2.1), now #d8e0f0 1.8 with sun #fff2d4 1.9. Roof lip has twice the columns (narrower streaks). Garden and shell palettes and terrain untouched.
- Gate signs PASS: `hub-gate-{garden,shell,drip}.jpg` and `-th.jpg`, hero 4 m before each gate. The DOM paper label did render in round 1; what looked like a blank label was the empty white plank on the 3D post (round-1 shots did not include the DOM). The plank is removed (all gate signs, so the sector exit signs too) and the label text is now 20 px / 800 (was 15 px / 600). EN and TH names read.
- Criterion 1: hub camp view 63 calls / 107,348 tris (round 1: 63 / 107,420; before G6b 63 / 107,324, so +0 / +24). At 4 m from the gates (16-yaw max): garden 66 / 107,536, shell 72 / 107,548, drip 71 / 112,280; round 1 code measured the same way: same calls, +72 tris each.
- Criterion 6: budget max garden 37 / 97,106, shell 39 / 76,410, drip 39 / 83,796 (was 80,340; roof columns). First build 123 / 87 / 91 ms on a cold load, 62-96 ms on a later one. JS 239.38 KB gzip.
- Criterion 2: 3 round trips on foot (one per sector), plus 3 more: hub `renderer.info.memory` 29 geometries / 5 textures before and after every trip, inside 51-52 / 5. Programs (32, 35, 40) and DOM nodes (177, 240, 292) grow on the first visit to each sector and stay at 40 / 292 on trips 4-6.
- Console: no errors or warnings from the game; the only entry is a 404 for `/favicon.ico`.
- `gen-check.mjs` ALL OK; `gen-geo-check.mjs` all PASS, exit 0; `layout-check.mjs` PASS.
- Not re-run: climbAll (no climb, layout or boulder geometry change), criteria 3, 5, 7, 8.
