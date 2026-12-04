# L1b: lead routes on every big face (level 0, owner 2026-12-04)
Design: docs/DESIGN.md "L1b Routes on every big face" and "Lead climbing". Base `main` (e31f9c5 or later). Read the Logs of L1, G13c, G6a (lead mode, Camp Pillar route, bare-rock holds, the generator, hub budget fixes).
Own: a seeded route builder for lead faces (new `src/climb/leadRoutes.js` or under `src/world/gen/`), `src/world/karst.js` (which faces get routes, route signs), `src/climb/lead.js` (more than one route; Nok walks to the chosen foot), `src/npc/` for Nok's walk, `src/ui/` route sign / journal list, `src/config.js`, `src/data/strings.js`. Keep `src/climb/climber.js` hooks minimal: G14c edits input and feet in parallel. Do not touch feet, input, dyno, shake.
Rules: every big limestone face of the hub karst ring (and the camp wall) gets 1-3 routes 10-15 m, 5c-7a (French with YDS in brackets), holds by the G13c bare-rock rules, bolts 1.5-2.0 m (first at 2.5-3 m), two-bolt anchor. One face = one merged mesh for its holds + bolts; faces farther than about 25 m are not built (build on approach, keep built ones). Same seed = same routes. Make the builder reusable for L4 (25-30 m) later.
Budget for this card: JS net <= +5 KB gzip (main 273.36 of 280; G14c takes up to 1.5). Hub <= 100 draw calls and <= 120k tris measured standing at the busiest route foot and while climbing the highest new route.
Pass: scripted (`scripts/l1bChecks.js`): count of faces with routes and routes per face; grades in range; bolt spacing; anchor reachable from the top hold; each route climbable by the driver (or a reachability check from the generator); a fall after a clip caught on a new route; Nok walks to the chosen foot and belays; route sign and journal list show grades; seed stable across reloads. L1 Camp Pillar 6a unchanged; G2, G9, G12, G12b, G13c, G14, G15a, G16a checks; overlap 0; budget as above; JS <= 280 KB; 0 errors; build. Screenshots docs/cards/shots-l1b/ (a face with its route sign, climbing a new route high up, Nok at a new foot) at 390x844 and 1180x820. Thai strings logged.
## Log

2026-12-04, dev, branch `claude/l1b-routes-555c5b` (from main 00f8cc8). Dev server 5234, `?debug`, headless Edge through `scripts/g7Shot.mjs` with `G7URL`. **Built: 23 lead routes on 19 karst faces (Camp Pillar 6a stays the camp wall's only route). `npm run build` passes: JS 278.31 KB gzip (main 273.36: +4.95, limit +5); no new packages.** Not merged, not pushed.

Files: new `world/gen/leadRoute.js` (route as data, any height: L4 only passes more bolts), `world/gen/leadFaces.js` (which pillars, buttress surface, places), `world/gen/raster.js` (front-depth raster, moved out of `climb/wall.js`), `climb/leadRoutes.js` (build on approach, one mesh per face, markers, sign label), `scripts/l1bChecks.js`; changed `main.js`, `config.js` (`karstWalls`, `K.lead.face`, `K.lead.near`), `climb/wall.js` (`b.maxS`, uses raster.js), `world/npcs.js` (Nok walks), `world/karst.js` (hands out its pillars), `world/boulders.js` (two exports), `world/colliders.js` (walk area along the cliff foot), `world/terrain.js` (shelf radius), `world/props.js` (no trees on the new paths), `world/gen/layout.js`, `ui/journal.js`, `vite.config.js`, `scripts/g7Shot.mjs`. **`climber.js`, `lead.js`, `climbCam.js`, input, feet, dyno, shake: not touched.** `strings.js`: no new strings.

Pass criteria (`scripts/l1bChecks.js`, raw `shots-l1b/checks.txt`):
- faces and routes: 19 karst faces, 23 routes (facem22, face50, face77, face149 have 2); camp wall: lead1 only: PASS.
- grades 5c .. 7a (three each of 5c .. 6c+, two 7a), length 10.7-14.9 m, face angle -14 .. +12 deg: PASS.
- bolts: first at 2.52-2.90 m, gaps 1.54-1.89 m (design 1.5-2.0), two-bolt anchor, longest move 0.79 m: PASS.
- anchor reachable from the top holds: 23/23 (shoulder 0.60 m at most). Driver, average, fresh save: 23/23 sent, 0 pops, peak pump 36 (k122 5c) to 98 (k140 6c+): PASS.
- walk: every marker and belay spot reachable from camp: PASS.
- fall after a clip: k41 (3 clips), k149b (5), k122 (6): caught, hang, Take -10/s, lowered to the ground: PASS.
- Nok: to k41 57.7 m in 10.4 s, no jumps, ends on her spot, rope end 0.14 m from her; climb started far away: 2.9 m left, 0 after 1.5 s; walks back to the pillar: PASS. On the longest walk tried (to km22a, 19 s) she took 2 of the 1.5 m catch-up steps.
- sign label and journal Camp list show names and grades (27 rows): PASS. Seed hash cfb222d6 the same after a reload: PASS.
- budget, all 23 faces built, 20 yaws at every foot: worst 101,910 tris / 91 calls (k68 foot); climbing the three tallest to the anchor with a fall: 75,934 / 49; every hold of every route learned: worst foot 115,880 / 91 (limits 120,000 / 100): PASS. Camp (L1 budget script): max 107.9k / 80 calls, about 10k tris under main.
- HUD (hint, rope bar, chip, feet, clip, shake) against holds in reach, whole climbs of k50a, k149b, lead1 at 1180x820 and 390x844: 0 overlaps: PASS.
- JS 278.31 KB (+4.95): PASS. `npm run build` passes; the built game under `vite preview`: a face built and a route entered, no console errors. 0 page errors in the headless runs.
- a face builds in 75-230 ms (median 107, headless desktop) when first approached.

Regression against an untouched copy of main 00f8cc8, same run files with seeded Math.random (`shots-l1b/regression.txt`):
- identical: G9, G12, G12b, G13c, G14, G15a (levels .. oldSave), G16a, L1 (Camp Pillar 6a unchanged).
- G15 hubRun / sectorRun / overlap / journal: identical but one overlap sample count (24 main, 23 branch), 0 hits.
- G2: inside 20/20, outside 0, displacement 20/20, two pointers OK, falls 10/10. Differs from main only in one outside trial skipped (19 tried, not 20) and one back-to-walk time (2.12 vs 1.95 s).
- `__g13c.release` called without arguments errors on both (not run).

Calls made that the card / design did not spell out (lead to confirm):
1. "Face" = each ring pillar tall enough for 5 bolts (19). The 4 broad ones (radius >= 9.4) get 2 routes, the rest 1. No face gets 3.
2. A route climbs a generated buttress strip laid on the front of its pillar (the pillar mesh itself is unchanged).
3. The walk area now reaches along the cliff foot (not across the gate passes), with a flattened shelf at each foot, dirt trails, and nearby jungle trees removed.
4. Grades go by steepness (steeper = harder, seeded nudge), spread evenly over 5c..7a. A rest jug every 2nd clip below 6b+, every clip from 6b+; the anchor sits between the top two holds.
5. Route names are the game's own seeded word pairs (adjective + food / animal, as in the sectors), not hand-written names: no new strings, saves JS.
6. The shader does not draw flush holds, so they are left out of the face mesh's index. Learned holds are drawn route by route, nearest (or climbed) first, up to 9000 tris; a farther route over that cap shows only its chalk ticks.
7. Standing at a karst route, boulders more than 10 m away cast no shadow (14.7k tris).
8. JS: the L1b code alone is about +5.6 KB. To fit +5, `vite.config.js` now also cuts two unused three.js shader programs (background, distance: no texture background, no point-light shadows) and Vite's modulepreload polyfill (one chunk, nothing preloaded), about -0.66 KB together. The built game was checked with `vite preview`.
9. Nok heads for the nearest lead marker within 12 m, walks 5.5 m/s along an arc round the valley, takes a 1.5 m step past anything she catches on, and is brought to 3 m if a climb starts while she is farther.

Thai strings for the owner to check (route names, built from existing word pairs): สับปะรดเค็ม · หมึกขี้เกียจ · มะละกอเผ็ด · ตุ๊กแกง่วง · กล้วยเหนียว · กุ้งสีทอง · ส้มโอยามเช้า · นกกระยางโยกเยก · ทุเรียนตัวน้อย · เต่าช่างคุย · มะพร้าวแดดจ้า · ควายมึนงง · ลิ้นจี่ลมโชย · ปูเสฉวนกรอบ · ก๋วยเตี๋ยวหวาน · จิ้งหรีดสะลึมสะลือ · มะม่วงเค็ม · ปูขี้เกียจ · ข้าวเหนียวเผ็ด · นากง่วง · สับปะรดเหนียว · หมึกสีทอง · มะละกอยามเช้า

Not done / not checked: real iPad / touch / GPU (the face-build hitch there is unknown); a human walking to and climbing any new route; whether grades feel right (only the driver); how the routes with many learned holds look when the cap hides a farther one; far boulders losing their shadow, by eye in motion; Thai on screen; routes with 25-30 m (L4) not generated; sector round trips beyond G15 sectorRun. In `nok-390x844.png` the route pill covers part of the player and sits close to Nok. Only 2 of 19 faces were looked at closely in screenshots.
Merge note: `climber.js`, `lead.js` untouched; `main.js`, `config.js`, `climb/wall.js`, `scripts/g7Shot.mjs` may conflict textually with G14c, and G14c's JS adds to the 278.31 (280 total).
