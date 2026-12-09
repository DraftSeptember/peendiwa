# L1d + C6: lead routes on the natural cliff, fewer and each with character (level 0, owner 2026-12-09)
Design: docs/DESIGN.md "L1d Routes on the natural cliff", "Consolidation" > C6, "Owner 2026-12-09: focus". Base `main` (PERF1 + L6 merged, sound off). Read the Logs of L1b, L4, L1c, L6, PERF1 (fixed-on-cliff build, face cache, route data, checks).
Own: lead route placement and building (`climb/leadRoutes.js`, `world/gen/leadFaces.js`, `world/gen/leadRoute.js`, `climb/cliff.js`, `climb/faceCache.js` signature), the karst pillar / massif surfaces only where a route sits (`world/karst.js`), route names and descriptions (`world/gen/names.js`, `src/data/strings.js`), the journal route list, `src/config.js`, and the l1b / l4 / l1c checks' expected values. Another dev works on B1 (belay as the player) at the same time in `climb/lead.js`, `climb/rope.js`, `world/npcs.js` and a new `climb/belay.js`: keep your changes there minimal, and keep the route data shape (ids, holds, bolts, anchor, belay spot) so B1 can use it.
Rules:
- No buttress strip in front of the rock. Holds, bolts and the anchor sit on the natural pillar / massif surface as it is. Where the rock is too smooth, too steep or too lumpy for a line, choose another spot on that face or drop the route. Don't add rock that sticks out.
- Keep about 12 lead routes on the ring and the back mountain (today 23 + 2). Keep at least 2 long (>= 20 m) lines on the back mountain. Pick the best fits for the rock, spread over grades 5c-7a.
- Each kept route: a hand-written name (EN + TH, our own words), one line in the journal describing it, a named crux and one feature (tufa ladder, slab, roof bulge, crack, ledge rest).
- L6 cave lines: keep as they are, unless their rock strip visibly sticks out of the cave rock; then fold it into the cave rock the same way. Report which.
- L1c rules stay: built once at load, fixed on the cliff, no show / hide, no re-merge. PERF1 face cache must invalidate on the new data.
- Saves keep learning per route id where the id remains; dropped routes leave the journal quietly (no error, old saves load).
Budget: hub <= 100 draw calls and <= 120k tris anywhere, JS <= 320 KB gzip. Fewer routes should lower calls and load time: report before / after.
Pass (PC only: 1180x820 and 1920x1080): scripted check that no route's holds, bolts or anchor sit more than 0.12 m off the natural rock surface and no added rock mesh sticks out of a pillar / massif; route data (count, lengths, grades, bolt gaps, anchor reachable); the practised driver sends every kept route; falls clear of the rock as before; `__l1c.fixed()` no-change walk; load time first / second visit; L6, W1, P1, G14, G14c checks unchanged; budgets; 0 errors; build. Screenshots docs/cards/shots-l1d/: three pillars and the back mountain before and after from the same camera, one route close up, the journal route list (TH and EN). Thai strings logged.
## Log

2026-12-09, dev, branch `claude/l1d-natural-cliff-d6335a` (from 8ece33c). Not merged, not pushed.

**Built**
- No buttress strips. Each route's climbing surface is the pillar / massif triangles already there, cut to the route's rectangle and lifted 6 mm so chalk can be painted on it (`skinGeo`, `world/gen/leadFaces.js`). `world/karst.js` unchanged.
- 12 routes (was 23 + 2): 10 on the ring, 2 long on the back mountain, each at a hand-picked spot (`C.climb.lead.ring` / `back.lines`). Camp Pillar and the 2 cave lines are unchanged.
- Each has an EN + TH name, a journal line, a named crux and one feature (`world/gen/names.js` `ROUTES`; journal list in `ui/journal.js`). The hard run of holds is placed at the named crux (`leadRoute.js`).
- The rest ledge is a thin lip along the rock, 0.1 m out at most.
- L1c structure and the face cache are as before. Saves are untouched.

**Routes**

| id | name | grade, length, feature | journal line | crux |
|---|---|---|---|---|
| `k14` | Full Belly / พุงกาง | 6c+, 12.6 m, roof | The rock swells out above the second bolt and stays out for a while. / หินป่องออกมาตั้งแต่หมุดที่สอง แล้วป่องอยู่อีกนาน | The Belly Button / สะดือพุง |
| `k23` | Slow Steps / ค่อย ๆ ย่อง | 6a, 14.8 m, slab | An easy belly, then a slab that asks for quiet feet. / ช่วงล่างป่องนิด ๆ ปีนสบาย ช่วงบนเป็นผาเอน ต้องวางเท้าเบา ๆ | The Tiptoe / ท่าเขย่ง |
| `k32` | Split Bamboo / ไม้ไผ่ผ่าซีก | 6b+, 12.5 m, crack | One thin seam runs up the middle. Pinch it and keep going. / มีรอยแตกเส้นเดียวกลางหน้าผา บีบให้แน่นแล้วไปต่อ | The Squeeze / ช่วงบีบ |
| `k41` | Candle Wax / น้ำตาเทียน | 6b, 10.8 m, tufa | Drips of old limestone make a ladder over the bulge. / หินย้อยหยดเรียงกันเป็นบันไดข้ามโหนก | The Last Drip / หยดสุดท้าย |
| `k59` | Elephant Trunk / งวงช้าง | 6c, 14.7 m, tufa | A gentle start, then long tufas on rock that leans over you to the top. / ช่วงแรกใจดี แล้วหินย้อยยาวพาขึ้นผาที่เอนคร่อมหัวจนถึงยอด | Tip of the Trunk / ปลายงวง |
| `k77a` | Gecko Nap / ตุ๊กแกงีบ | 6a+, 11.3 m, crack | A smooth, almost upright face with one thin seam where geckos like to nap. / ผาเรียบเกือบตั้งฉาก มีรอยแตกบาง ๆ เส้นเดียวที่ตุ๊กแกชอบมางีบ | The Smooth Patch / หย่อมหินลื่น |
| `k104` | Hammock Break / พักเปลญวน | 5c, 14.3 m, ledge | A friendly line with a ledge half way up to catch your breath. / เส้นทางใจดี มีชะง่อนให้ยืนพักหายใจกลางทาง | Out of the Hammock / ลุกจากเปล |
| `k122` | Big Handfuls / เต็มไม้เต็มมือ | 5c, 11.4 m, roof | Steep, but every hold is a good handful. A first lead outside the camp. / ชันแต่มือจับใหญ่เต็มมือ เหมาะเป็นเส้นนำปีนแรกนอกแคมป์ | The Long Reach / ช่วงเอื้อมไกล |
| `k158` | Buffalo Hump / โหนกควาย | 6c, 14.4 m, roof | Steep from the third metre to the chains. Rest wherever you can. / ชันตั้งแต่เมตรที่สามยันห่วงบนยอด เจอที่พักตรงไหนก็พักตรงนั้น | Over the Hump / ข้ามโหนก |
| `k176` | Monsoon Chin / คางมรสุม | 7a, 10.8 m, roof | Short, steep and blunt, like a chin stuck out into the rain. / สั้น ชัน และดื้อ เหมือนคางที่ยื่นออกไปรับฝน | The Jawline / สันกราม |
| `back1` | Long Lunch / มื้อเที่ยงยาว | 7a, 23.7 m, ledge | A very long wall. Eat on the ledge before the hard part. / ผายาวมาก แวะกินข้าวบนชะง่อนก่อนเจอช่วงยาก | After Lunch / หลังมื้อเที่ยง |
| `back2` | Sea Window / หน้าต่างส่องทะเล | 6b, 26.5 m, crack | A long seam climbs the mountain until the whole bay opens behind you. / รอยแตกยาวพาขึ้นเขาจนเห็นอ่าวทั้งอ่าวอยู่ข้างหลัง | The Window Frame / กรอบหน้าต่าง |
| `drip-r1` | Rain Gutter / รางน้ำฝน | 6c+, 14.6 m, tufa | Tufas lead out of the cave the way the rain comes in. / หินย้อยพาออกจากถ้ำ สวนทางกับน้ำฝนที่ไหลเข้ามา | The Bend / โค้งราง |
| `drip-r2` | Bat Hour / ชั่วโมงค้างคาว | 7b, 14.9 m, roof | The full roof, hanging the way the bats do at dusk. / เพดานถ้ำเต็ม ๆ ห้อยแบบค้างคาวตอนพลบค่ำ | Upside Down / หัวห้อย |

Dropped ids: km22a, km22b, km13, k50a, k50b, k68, k77b, k113, k131, k140, k149a, k149b, k167.

**Pass** (headless Edge, 1180x820 and 1920x1080 unless noted, 0 errors)
- PASS surface (`scripts/l1dChecks.js`): holds, bolts, anchors, ledges at most 0.02 m off the natural rock (limit 0.12); 5,328 vertices of added route rock, worst 0.01 m.
- PASS route data: 12 routes, 10.8-26.5 m, 5c-7a, 2 over 20 m; first bolt 2.6-2.8 m, gaps 1.6-1.9 m; anchor reachable 10/10 on the ring (shoulder <= 0.63 m) and on both long lines; markers and belay spots walkable.
- PASS driver: practised sends 12/12. Also average pace on a fresh save 12/12 (1180x820).
- PASS falls (1180x820): all caught; hanging and lowering the hips stay >= 0.27 / 0.26 m off the rock (main: 0.27 / 0.26).
- PASS `__l1c.fixed()`: 1214 frames, 28 meshes, 0 changes. learning, switching, sameImage pass.
- Load, first frame, median of 5: first visit 2408 -> 1767 ms, second 1127 -> 931 ms (main -> branch; faces built 54 -> 16).
- PASS L6, W1, P1, G14, G14c against main: G14 and G14c identical; L6 identical but timings; W1 and P1 differ only where they list the ring's routes or their holds. Gauge overlap 0.
- PASS budget: walk of the hub at most 96.4k tris and 95 calls (main 111.0k, 95); at the start spot 71.3k / 59 (main 78.1k / 60); climbing at most 94.7k / 70. Fewer routes did not lower the busiest view's call count. Walk frames p95 6-7 ms, as main.
- PASS old save with ticks, learning and projects on dropped ids: loads, journal shows 16 rows, no error, the data stays in the save.
- PASS camera: rock never between the camera and hips, head or hands at 72 stances; 0 of 286 holds in view hidden in Look.
- Build passes, JS 306.01 KB gzip (main 304.45, limit 320).

**L6 cave lines: not changed.** In my views each is a rib running from the cave floor up into the roof, not a flat strip in front of rock (`cave_l6_front_unchanged_1180`, `cave_l6_side_unchanged_1180`). This is a judgement by eye: owner may overrule.

**Calls I made** (lead / owner may overrule)
- Every kept id has a new line and new holds, and k32, k41, k77a, k122 now stand on another pillar. An old tick or learned hold under a kept id shows on the new line.
- The natural rock leans up to 19.5 deg (main's strips up to 12.4), so a leaning line gets easier holds (one step per 5 deg past 4), no slopers past 9 deg and more rests. The grade on the sign counts the lean.
- k41, k77a, back1, back2 have a rest jug under every clip: without it the fresh-save driver failed or pumped out.
- The flat shelf at a route's foot reaches up to 3.6 m in (was 2.2), where the rock leans back and the hill would cover the first holds.
- The route rock on the hub now takes shadows, as the karst under it does.
- Texts were matched to how each spot really leans, so Gecko Nap is a crack, not a slab, and only Slow Steps is a slab.

**Thai strings (new)**: route names, journal lines and cruxes in the table; journal label ช่วงยากสุด; features บันไดหินย้อย, ผาเอน, โหนกหินยื่น, รอยแตก, ชะง่อนพัก.

**Not verified**
- No person has played it; headless Edge only, no hand check of feel or grades.
- Thai wording not read by anyone but me.
- Not tried together with B1. `climb/lead.js`, `rope.js`, `npcs.js` untouched; route data shape unchanged.
- That an old face cache from main's build is dropped: by reading the stamp (it holds the build's script name), not by a run.
- Seen while testing, same on main: P1 "Start here" on the section that begins at a rest ledge puts the hips above the bolt you hang from (you are standing on the ledge).

**Screenshots** `docs/cards/shots-l1d/`: pillar14, pillar59, pillar104, backmountain (each `_before_` and `_after_`, same camera), closeup_k104_1920, journal_k104 / journal_k41 (`en`, `th`), cave_l6 (2).
