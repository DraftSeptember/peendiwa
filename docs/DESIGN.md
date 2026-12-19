# Design contract (lead)

Units are metres, Y up. All tunables live in `src/config.js`. Dependencies: three + vite only, plain JS modules.

## Identity (must stay our own)
Andaman limestone bay in late-afternoon warmth. Not a town. ArtRef.mp4 only supplies technique: toon, ink outline, wide lens.
- Palette: sky #57bdb5 to #bfe6d8 at the horizon, sea #2f9c9a, sand #f0dfb8, limestone #e9e2cf / shade #a9aca0 / stain #8a6f55, foliage #5f9b4c / #3f7a45, accents terracotta #d9683c, marigold #f2b441, ink #26312f.
- Sky: gradient + flat stacked cumulus + karst islets on the sea. No diagonal paint streaks.
- Hero: adult climber. Bucket hat (marigold), teal tank top, loose terracotta Thai fisherman trousers, barefoot on the ground, chalk bag at the back. Climbing shoes (deep teal upper #2f6f6a, dark rubber #4a4440, read against the marigold pad and pale rock) clip to the back of the belt while walking, go on the feet for a climb, and come off after it (owner 2026-12-02, card G5). No satchel, no school clothes.
- UI: round limestone-pebble buttons, warm paper bubbles with wobbly hand-drawn SVG outline and a tail. System font stack (rounded/handwritten), Thai glyphs must render.

## Modules
- `core/`: `loop.js`, `input.js` (walk intent + raw pointers), `save.js` (localStorage key `peendiwa.v1`, try/catch), `modes.js` (walk | climb | fall)
- `render/toon.js`: 3-step MeshToonMaterial factory, cached by colour. `render/post.js`: scene to one target with depth texture, then ONE composite pass: ink outline from depth and depth-reconstructed normals, then barrel, then light grade. No second geometry pass.
- `render/lens.js`: **single source of the distortion**; GLSL and JS versions, exports `screenToRay(x, y, camera)` and `worldToScreen(v, camera)`. All picking and all DOM bubbles go through it. Barrel: source = d*(1+k*r2)/(1+k*rCorner2), so corners land exactly on corners (no black edge).
- Camera (C7, owner 2026-12-19, replaces N20): like the reference video's technique, a close low follow and a very wide curved lens. FOV 116 vertical at the corners (portrait: horizontal >= 58); lens k 1.0 (barrel: centre zoom 1 + k = 2, corners untouched, no black corner). The walk camera sits 2.7 m back (2.6 in portrait), 1.8 m up (about shoulder height), looks 0.95 m over the hero's chest: the hero is about a third of the screen high, low in the picture (centre ~78% down), the sky above, the level horizon bends about 3% of the screen height towards the edges. The climb cams come in about 20% (camera a little under the climber, looking up). To go back to N20: lens.k 0.05, FOV 74, 5.4 m back, 2.55 m up, aim 0.75 (see the comment in config.js).
- `char/rig.js`: **a pose is a map of 15 joint world positions** (head, neck, chest, hips, and L/R shoulder, elbow, hand, hip..knee, foot as needed). Walk animator, climb solver and ragdoll each just output joints; one renderer draws tapered segments between joints using InstancedMesh shared by hero and NPCs.
- `world/`: `terrain.js` (`groundHeight(x,z)`), `boulders.js`, `props.js` (instanced/merged), `colliders.js` (circles), `npcs.js`. Area about 90 x 90, sea south (+Z), limestone walls arc on the other sides, camp in the centre, jungle trail to the boulders.
- `climb/`: `problems.js` (data), `climber.js` (logic), `ik.js`, `ragdoll.js`, `climbCam.js`
- `ui/`: `joystick.js`, `bubble.js`, `journal.js`, `buttons.js`, `stamina.js`
- `?debug` exposes `window.__game` (state, renderer.info, teleport(x,z), setMode) and a tiny FPS/draw-call readout.

## Walk
Speed 3.2 m/s (run 5 when stick > 0.85 or Shift), acceleration 12, turn 10 rad/s. Camera 3.6 m behind, 1.9 m up, drag right half / mouse drag to orbit, gently auto-follows after 1.5 s, pulled in by colliders and ground. Joystick appears under the left thumb. Marker: ring + arrow; within 1.6 m show "Climb" pill (tap or E).

## Problems (wall faces are boulder meshes; holds are placed by raycast onto the mesh, so each hold has position + normal)
| id | name | grade | angle | holds | mix |
|---|---|---|---|---|---|
| easy | Morning Papaya | V0 | slab -8 deg | 9 | jugs, pockets, 1 tufa |
| mid | Tufa Noodle | V2 | vertical to 15 deg over | 11 | tufas, pinches, crimps, 1 rest jug |
| hard | Long Tail | V4 | 35 deg roof bulge | 12 | crimps, slopers, pockets, 1 rest jug |

Heights 3.2 to 4.5 m. Neighbouring holds reachable: next hold <= 0.85 x reach from some legal stance. Each type has a distinct silhouette and colour: readable without text.

## Climb rules
- Reach: shoulder-to-hand max 0.78 m; body leans/shifts up to 0.35 m toward a dragged hand while the other hand is anchored, and rises as feet step up.
- Drag is **relative**: the pointer delta moves the hand in the wall plane at on-screen 1:1, so the thumb never hides the hand. Left half = left hand, right half = right; simultaneous pointers by pointerId. Desktop (F3): LMB is always the left hand and RMB always the right, wherever the cursor is; feet and hips need Shift; no context menu anywhere on the page.
- On release: nearest hold within 0.28 m of the hand and within reach = grip (snap 0.12 s). Otherwise the hand dangles and can be dragged again. Both hands off > 0.35 s = fall. While dragging, highlight the hold that would grip.
- Start: two hands on start holds. Finish: either hand grips the top hold, the other hand too or 1 s held = complete, mantle fade, tick.
- Stamina 100. Drain/s by hold: jug 1, tufa 2, pocket 2.6, pinch 2.9, sloper 3.2, crimp 3.9. Two hands = average; one hand = x1.3. Angle: x0.6 slab, x(1 + overhang/35). Two hands on jugs/rest and no drag = +10/s. (G2b: tuned for human pace; lead start value was overhang/60, tuned to /35 so hard ends at 5-40 at average pace)
- Feet: nearest foothold/hold 0.55 to 0.95 m below the hips on their side, else smear by raycast; never animate more than one foot at a time.
- Fall: 0 stamina or both hands off = Verlet ragdoll seeded from joints and velocity (15 points, distance constraints, 4 iterations at 60 Hz fixed step, ground + pad + boulder collision, pad bounce). Settles or 2.5 s = get up, back to walk at the marker.

## NPCs and journal
- Nok (chalky, at camp, hints on easy and mid) and Uncle Daeng (hammock by the sea, hint on hard + quest: send any problem, come back). 4 to 6 lines each, reacting to ticks. Within 2.2 m: "..." bubble; tap or E advances; typed on.
- Journal: paper card with 3 problems, grade, hand-drawn topo SVG generated from hold data, attempts, tick date. Stored in save.

## Locations and map (owner 2026-12-02, cards G6a / G6b / G6c)
One limestone bay, several **sectors**. The hub (today's bay: camp, beach, Nok, Daeng, the 3 hand-made problems) stays exactly as is. New sectors sit **outside the karst ring**, each its own small scene reached through a gap in the ring. Their boulders, problems and layout come from a seed, so the same seed gives the same crag on every visit and ticks keep working. Research basis: docs/research/OUTDOOR_CLIMBING.md sections 3, 4, 8, 11 and the flags at its end.
- **Seed:** `C.world.seed = 'peendiwa-1'` (fixed, shared by every player). Sector seed = hash(world seed, sector id). One seeded RNG per purpose (layout, shapes, holds, names) so changing one table does not reshuffle the rest. `C.world.genVersion = 1` is saved; ids never change for a given version.
- **Sectors (all made-up names, no real crag names or layouts):**

| id | name (EN / TH) | gate in hub ring | feel (research) | boulder kinds | grades | light grade |
|---|---|---|---|---|---|---|
| hub | Camp Bay / อ่าวแคมป์ | - | as today | fixed 3 | V0 V2 V4 | as today |
| garden | Tufa Garden / สวนหินย้อย | east, about 0 deg | jungle: green fill, dappled light, tufa columns, roots | vertical, tufa wall, slight overhang | V0-V3 | jungle dapple, warmer greens |
| shell | Shell Beach / หาดเปลือกหอย | west along the shore | coast: low boulders on sand, polished slopers, tide pools, longtail at anchor | slab, low bulge, prow | V0-V2 | bay glare, brighter sand |
| drip | Drip Cave / ถ้ำหยดน้ำ | north behind Long Tail | cave mouth: roof, stalactites, teal-violet shade (research flag 2), sea light under the roof | overhang, roof, cave lip | V2-V5 | overhang shade shifted to #8f93a8, no grey |

- **Sector scene:** a clearing about 56 x 56 m (noise-blob edge), its own karst wall arc, one gate back to the hub. 5 to 7 boulders, one problem on each front face. Props scattered from a per-sector biome table (trees/palms/roots/shells/stalactites), reusing existing instanced meshes. No shops, no buildings (research flag 5). No NPCs yet.
- **Layout generator (per sector):** Poisson-disc boulder spots, spacing >= 9 m, every marker >= 4 m from any other marker and visible from the gate along a trail; trails are a minimum spanning tree from the gate over the markers, smoothed; trees keep 5.5 m off trails and 3.5 m off markers (same rules as hub props).
- **Boulder generator:** `boulderGeo` takes `kind` instead of switching on `id`: slab, vertical, overhang, roof, prow, tufaWall, caveLip. Size w 3.6-5.4, h 3.2-4.6, angle range per kind. Existing hub boulders map to slab / overhang / roof and must look identical.
- **Problem generator:** a pure function `genProblem(rng, kind, angle, h, targetGrade)` returns the same hold format as problems.js. Rules: 9 to 13 holds, start pair at y 1.55-1.75, zigzag left/right, last hold within 0.5 m of the top, every next hold within 0.85 x reach from some legal stance (same check G2 uses), hold-type weights per grade (V0 jug/pocket heavy, V4+ crimp/sloper heavy), one rest jug on V3 and up. Grade is then **measured, not chosen**: simulate an average-pace climb (1.6 s per move) with the climb drain rules; end stamina bands V0 >= 75, V1 60-75, V2 45-60, V3 30-45, V4 15-30, V5 5-15; outside every band = reject and retry (max 30 tries, deterministic). Names: adjective + food/animal word lists in EN and TH, seeded (style of "Morning Papaya").
- **Ids and save:** problem id `<sector>-<n>` (n from 1 in layout order). Save gains `sector` (last sector) and `genVersion`. Hub ids stay easy/mid/hard. Unknown ids in old saves are kept, never deleted.
- **Gates:** a gap of 2 pillars in the hub karst ring with a wooden arrow sign and the sector name on a paper label. Walking into the gate zone (radius 2 m) fades out 0.35 s, disposes the current sector scene (geometry, materials, colliders), builds the next, fades in at its gate facing inward. First build of a sector <= 150 ms on this machine (measure and log), then cached for the session.
- **Budget per scene (L3 stays as is):** hub unchanged. Each sector <= 70 draw calls and <= 110,000 triangles including shadows, all JS still <= 250 KB gzip. Only the scene you stand in exists.
- **Map page (journal):** a new first page "Map" drawn as hand-drawn SVG from the same layout data: coastline, karst ring as wobbly bumps, the hub and 3 sector blobs, dashed trails, boulder pebbles (filled = ticked), a little marigold hat for "you are here". Tap a sector: the journal flips to that sector's problem list (same card style as today). No fast travel. Generated text must read in Thai.
- **Later, not in G6:** NPCs in sectors, chalk/tick wear decals (research section 7), brushing, weather per sector, a "new season" reseed.

## Climb mechanics (owner 2026-12-03, source docs/GAME_MECHANICS.md, cards G12-G16)
Our take on the GDD, kept cozy: falling is never a game over, every penalty is short, the default auto-feet stay so a touch player can still climb with two thumbs. All numbers live in `src/config.js` (`K.pump`, `K.core`, `K.mastery`, `K.feet`, `K.train`). Touch mapping of the GDD inputs: half-press = drag the hand onto a hold and hover (feel); full press = release (commit); scroll/directional micro-adjust = mouse wheel on desktop, no touch equivalent. No new packages; haptics = `navigator.vibrate` where it exists, no-op elsewhere.

Phases (each phase is a card; a later card builds on the earlier ones):
| card | GDD | scope | depends |
|---|---|---|---|
| G12 | §4 | Core stamina + forearm pump, per-type hold behaviour, shake out, chalk up, two gauges | G11 |
| G13 | §2, §3 | hold mastery (Unknown / Familiar / Dialed-in) saved per hold, feel-then-commit grip, grip stability ring on the hand, inspect mode, tick marks, haptic + audio feedback | G12 |
| G14 | §5 | foot mode (feet button), edging / smearing / heel-toe hook, hips-in + flag, cut loose | G12 |
| G15 | §6 | 4 attributes + XP, base-camp training (hangboard, campus board, mobility mat, 4x4), tendon fatigue, skin / calluses, perks | G13, G14 |
| G16 | §7 | V0-V10 grades from the force sim, sit start / crux / 2 s finish, chalk density + decoy chalk by grade, undercling type, deadpoint, two betas per route | G13, G14 |

### G12 Core + pump
- Two gauges replace the single stamina. **Pump** 0-100: rises while hands grip; at 100 the hand on the harder hold opens (dangles) and pump drops to 85; it is not a fall by itself. **Core** 0-100: each new hold gripped costs 1.5 x angle factor; regained +3/s on a rest; below 15 the reach drops from 0.78 to 0.62 m (no big moves) until it is back over 30. Fall stays: both hands off > 0.35 s. `stamina <= 0` no longer falls.
- Pump rate %/s per hand on the hold, averaged over gripping hands, x1.3 on one hand, angle factor as today (x0.6 slab, x(1 + overhang/35)): jug 1, tufa 2, pocket 2.6, sloper 3.2, pinch 3.6, crimp 4.5. Overhang > 20 deg with both feet smearing: x1.25.
- Rest: two hands on jugs, no drag = -10/s. **Shake out**: one hand on a jug, the other hand dangling and still for 0.5 s = -14/s while it shakes (hand swings 4 cm at 3 Hz). **Chalk up**: pebble button (and C) while a hand dangles: 1.2 s hand-to-bag, pump -8 at once and that hand's rate x0.85 for 8 s; chalk puff.
- Crimp: the same crimp held 4.5 s with no move of either hand = tremor (hand jitter 3 mm, vibrate 15 ms every 0.3 s); 6.0 s = that hand pops. A grip by either hand resets the timer.
- Sloper: hips more than 0.25 m above the sloper grip, or the pull (shoulder to hand) more than 70 deg off the hold normal, slips that hand after 0.4 s (chalk dust).
- Pinch: while the other hand is dragging, the body may lean 0.45 m instead of 0.35 (side-pull stability).
- UI: the bar becomes two: a thin core bar and the pump bar (forearm icon) in the same pebble style; pump bar pulses over 80. Audio: breathing gets faster over 60 pump.
- Tuning target (driver at average pace): easy, mid, hard still complete; hard peaks at 70-98 pump with 0 pops; a hold on a crimp for 6 s pops.

### G13 Hold mastery and reading
- Mastery per hold, saved (`save.mastery[problemOrBoulderId][holdIndex]` = attempts in which that hold was gripped): 0 = **Unknown**, 1-2 = **Familiar**, 3+ or tick-marked = **Dialed-in**.
- Unknown: pump x1.4, grip radius 0.22 m. Familiar: x1.15, 0.28 m. Dialed-in: x1.0, 0.34 m, snaps to the best slot.
- Feel then commit: a dragged hand within the radius of a hold for 0.3 s "feels" it: fingers spread pose, vibrate 10 ms, a soft rock-rub sound by surface (sandy on cream, smoother on polished). Releasing after the feel = grip. Releasing on an Unknown hold without the feel = grip with +8 pump.
- Grip stability ring: a thin ring round the hand, only while it grips an Unknown hold; radius shrinks and colour goes paper -> marigold -> terracotta as slip risk (pump, crimp timer, sloper angle) rises. No marker on holds (owner G11 rule stands).
- Inspect: at the climb marker a second pill "Look" orbits the camera round the face (drag), 0.6-2.5 m off the face; the topo page in the journal shows only the route's general line.
- Tick marks: in Inspect, tap a hold or a foot spot to draw a chalk tick under it (max 4 per problem, saved); a ticked hold is Dialed-in; tap again to wipe it.
- Wheel on desktop while a hand grips: rotate the wrist through the hold's grip slots.
- **Reveal by learning (owner 2026-12-03, card G13b; replaces G11 "type read by shape from the start"):** a hold's look follows its tier. Unknown = every type looks the same: a low rounded knob in the rock's colour with a plain soft chalk smear, no slot, hole, line or ribs. Familiar = the type's shape half grown (shallow jug slot, faint crimp line, shallow pocket dent, low tufa ribs, chalk starts taking the type's form). Dialed-in = the full G11 shape and chalk. One geometry per hold morphs between the plain knob and the full shape (reveal 0 / 0.5 / 1), so no extra meshes or triangles. A hold that changed tier eases to its new look over 1.2 s when the player is next at the wall.
- Learning: +1 for each attempt in which the hold was gripped; +1 more in that attempt if a hand popped or slipped off it, or the climber fell while holding it (max +2 per attempt). Tick mark = Dialed-in.
- Touch teaches before the eye: the feel on any hold gives a vibrate pattern and rub by type (jug one 40 ms thud; crimp two 8 ms taps; sloper one soft 25 ms; pinch 15+15 ms; pocket one 10 ms; tufa 20, 10, 20 ms).
- Topo in the journal: the route line and plain pencil dots; a hold's type glyph appears faint at Familiar and full at Dialed-in.

### G14 Feet and COG
- Auto-feet stay the default. A "Feet" pebble button (and F) toggles foot mode: the camera tilts 20 deg down, drags move the feet (left half = left foot), the hands stay put. A foot snaps to a foothold within 0.15 m (0.10 m if the spot is Unknown and not ticked); elsewhere it smears.
- Technique by placement: on a foothold or hold edge = **edge** (secure); on blank rock = **smear** (slips if the face overhangs > 10 deg or the foot is set more than 25 deg off the face normal); on a hold at or above hip height = **heel/toe hook** (that side's arm pump x0.5).
- COG: hips horizontally inside the feet span +/- 0.15 m with both feet set = **hips-in**, arm pump x0.5; one foot set and the free leg out to the side opposite the moving hand = **flag**, x0.6. Two feet lose contact on a face over 15 deg = **cut loose**: pump +30 at once, core -10.

### G15 Progression and training
- Attributes 1-10, saved: finger strength (crimp/pinch pump x(1 - 0.03 per level), Unknown crimp pop at +0.3 s per level), endurance (core max +5 per level, shake-out -1/s more per level), flexibility (reach +0.01 m and hook height range per level, hips-in window +0.01 m), route reading (attempts to Dialed-in -1 at levels 4 and 8).
- XP: grips by type -> finger, time on wall -> endurance, hooks and high feet -> flexibility, falls and newly Dialed-in holds -> route reading. Level n needs 40 x n XP.
- Base camp (near Nok): hangboard (hold a rhythm), campus board (timed taps up rungs), mobility mat (hold slow stretches), 4x4 (four short laps of the easy problem). 3 sessions per real day, shown in the journal.
- Over 3 sessions a day or over 5 pump pops in a day: tendon fatigue, finger strength -1 until the next real day. Skin: crimp/pocket grips over 60 in a day = thin skin, grip radius -0.02 until next day, then callus +1% friction (sloper slip angle +1 deg), max +10%.
- Perks: Silent Feet (flexibility 4: foot snap +0.03 m), Drop Knee (flexibility 6: on overhang with one foot hooked, pump x0.8), Micro-Shake (endurance 5: shake out on any hold at -4/s).

### G16 Grades and routes
- Grade V0-V10 from the existing force sim (G6a), bands: V0-V2 slab/vertical big jugs thick chalk; V3-V5 vertical crimps/slopers + 1-2 decoy chalked holds off the route; V6-V8 30-45 deg pinches/micro-crimps, sparse chalk; V9-V10 roof, no chalk.
- Route anatomy: sit start (start pose sitting on the pad), crux (the move pair with the highest required pump, marked only in the topo), finish = top hold held 2 s with both hands (today 1 s).
- New hold type undercling (pump 2.4; peels at once if no foot is set). Deadpoint: a release past reach (up to 0.95 m) costs core 15 and needs core > 30.
- Every generated route keeps two sequences that differ by 2+ holds: a power one (deadpoints) and a technical one (hooks/feet).

### G13c Bare rock: find the route yourself (owner 2026-12-04, replaces the Unknown knob of G13b)
- **Start:** the face is bare rock. Every hold of a route is flush with the rock and invisible (no knob, no slot, no ink line). The journal topo shows a hand-drawn pencil line of the route (start, general way up, top) and no hold dots.
- **Old chalk by grade (others' chalk):** faint smudges (40% of today's chalk strength, no in-reach lift) on some of the route's holds plus decoys off the route: easy / V0-V2 70% of holds + 1 decoy; mid / V3-V5 40% + 2 decoys; hard / V6+ 15% + 2 decoys; the generator's hardest band (V9+) none. Decoys are flush spots that feel like nothing.
- **Finding a hold:** drag a hand over the rock. Within the hold's radius for 0.3 s the hand feels it (G13 feel: fingers spread, vibrate by type, rub). Release after the feel = grip. Release on bare rock or without a feel = no grip: the hand slides 6 cm down, dust, and dangles; drag again. Radius by stage below. Auto-feet unchanged (they find footholds by themselves).
- **Stages per hold (learning counts of G13b: +1 gripped in an attempt, +1 more on pop/slip/fall from it, max +2; tick mark = stage 3):**
  0 = never found: invisible, radius 0.18 m, pump x1.4. 1 = found once: your own chalk smudge where your hand was, a pencil dot on the topo, radius 0.22. 2 = Familiar (2 counts): the shape grows out half (G13b reveal 0.5), radius 0.28, x1.15. 3 = Dialed-in (3+): full shape and chalk, type glyph on the topo, radius 0.34, x1.0. Each change eases 1.2 s at the next climb start.
- **Route progress:** first top-out = the topo line redraws through every hold you used, in order (your beta). Each later top-out darkens the line one step (3 steps).
- **Help when stuck:** 3 slides in a row (release with no grip) within 0.6 m of the topo line = the next unfound hold on the line gives off a faint chalk puff once (no marker that stays) and the topo line near it darkens. Resets after a grip.
- **In-reach chalk lift (G11)** applies only to holds at stage 1 or more.

## Lead climbing (owner 2026-12-04, cards L1-L3)
Cozy sport climbing on tall limestone. Reuses everything of the bouldering climb (bare rock + feel, pump/core, feet, progress). Grades: French with YDS in brackets, e.g. "6a (5.10a)".
- **Walls:** L1 = one or two long routes (10-12 m) on a big wall at the camp's edge; L2 = a new "Lead Cliff" zone by the sea (gate like G6b), 4-6 routes 10-15 m, made by the generator, with a new belayer NPC. Bolts every 1.5-2.0 m (first at 2.5-3 m), a two-bolt anchor at the top.
- **Rope:** Verlet rope (about 24 points) from the harness through every clipped quickdraw down to the belayer; drawn as one thin tube or line, one draw call. Slack 0.5 m.
- **Clipping:** a bolt within 0.7 m of a free hand can be clipped. Easy mode (default): a "Clip" pebble (and K) while one hand grips: the free hand pulls rope and clips in 1.2 s. Manual mode (setting): drag the free hand from the harness to the quickdraw and release within 0.12 m. While clipping the climber hangs on one hand (G12 one-hand pump). Missing a bolt is allowed.
- **Falls:** before the first clip = boulder fall onto the pad. After it: fall length = 2 x (height above the last clip) + slack + 0.4 m rope stretch, then the rope catches (soft stop, pendulum swing, ragdoll held at the harness). The climber hangs on the rope: "Take" rests (pump -10/s, core +3/s), then grab the rock again (feel rules) or "Lower" to the ground. A fall never ends the attempt; lowering does.
- **Belayer:** Nok at the camp wall (L1); a new NPC at the Lead Cliff (L2). The belayer pays out as the climber climbs; a short line on a fall and on the top.
- **Top:** clip the anchor (same clip rule) = sent; then lowered to the ground. Onsight (first try, no falls), flash, redpoint (after falls on earlier tries) recorded in the journal.
- **Camera:** follows the climber up a tall wall (keeps the climber in the lower-middle third), pulls back when hanging on the rope.
- **Budget:** L3 limits stand (hub <= 80 calls, <= 120k tris; a lead zone <= 70 calls, <= 110k tris).

### G12b Shake out you can find (owner 2026-12-04)
A "Shake" pebble (and S) shows while one hand is free and the other grips; the free arm shakes visibly (swing 6 cm, 3 Hz). Pump drop by the gripping hand's hold: jug -14/s, tufa/pocket -6, pinch/sloper -3, crimp cannot (pebble greyed, short line why). Core +3/s while shaking. Replaces the hidden one-hand-on-jug rule (that still works). First time pump > 60 on a climb: a hint card "Shake out on a good hold". Micro-Shake perk (G15a) adds -4/s on any non-crimp hold. Endurance bonus as G15a.

### G16a Dyno (owner 2026-12-04)
Both hands gripping: press and hold both (two pointers, or Space on desktop) to sink and charge (0-1 over 0.8 s, a small arc meter by the hips). Drag one pointer toward the target (desktop: mouse) and release both: the body jumps along the aim up to 0.78 + 0.42 x charge m. Catch window: release-to-grab is automatic if a found hold (stage >= 1) or a feel-able hold lies within the hand's radius at the top of the flight +/- 0.15 s; the player taps (or clicks) during the window to catch with the leading hand. Miss = fall (pad or rope). Cost core 15 (needs core > 30); catch adds pump +10. Feet cut loose on catch on faces over 15 deg (G14 rule). Works on boulders and lead.

### L1b Routes on every big face (owner 2026-12-04)
Every big limestone face around the camp gets 1-3 lead routes (10-15 m, 5c-7a), made by a seeded generator from the face mesh (holds by the G13c bare-rock rules, bolts 1.5-2.0 m apart, anchor), a small route sign at the foot, and Nok walks to belay at the chosen foot. All holds and bolts of one face are one merged mesh; faces far from the player are not built until near. Hub budget now <= 100 draw calls, <= 120k tris.

### G14c Grab the limb you touch (owner 2026-12-04, replaces the foot-mode toggle)
The owner found switching hands/feet with the "Feet" pebble awkward. New rule: no mode. A drag moves the limb nearest the touch-down point.
- Touch-down picks the limb whose on-screen point (hand, foot, or hips) is nearest, within 110 px (desktop 80 px). Then the drag is **relative** as today (the thumb never hides the limb). Nothing near: the old rule (left half = left hand, right half = right hand), so two-thumb play still works.
- Feet: drag a foot = the G14 foot rules (snap 0.15 m, edge / smear / hook). Released feet stay where put until a hand move asks auto-feet to step; a foot the player set is kept by auto-feet for 2 hand moves.
- Hips: drag the hips = shift COG directly (hips-in / flag are then easy to aim). Range as the G14 lean.
- The camera does not tilt any more; while a foot is dragged it eases 8 deg down and back.
- Show the grab points: small soft rings on both feet and the hips while climbing (fade after 3 climbs, setting to keep them). Feet pebble and F are removed; the G14 checks move to drags on the foot.
- Dyno (G16a) still uses two still pointers on the two hands; shake (G12b) unchanged. Desktop (F3): a plain click picks the button's own hand; Shift+click picks the nearest limb to the cursor, 80 px (feet and hips).

### F3 Hands you can steer and see (owner 2026-12-14)
- **Mouse:** left button = left hand, right button = right hand, at any cursor position; both buttons together work like two fingers (two pointers, the same 0.35 s before a fall when neither hand holds). Shift+click = the nearest limb (feet, hips; hands too). Plain click in mid-dyno is still the catch, the wheel still turns the grip. Touch is unchanged.
- **Which hand holds what:** every gripping hand has a ring at its hold (left teal, right terracotta) with a small L / R, drawn over the canvas, so the body never covers it; two hands close together stand side by side, L on the left. A dragged hand carries its letter, and the hold it would take gets a dashed ring. Where the body covers a hand, the hand and forearm are outlined through it (SVG, no draw calls).
- **Shiver before a pump fall:** from `pump.drop` - 20 the body and the gripping arms shake (the tired hand's arm most), stronger up to `pump.drop` and held above it; match, rest and shake out stop it. Drawn only: hands stay on holds, reach and camera read the still pose. No sound.
- **First time** (once per save): a card says to match the other hand on the same hold, let go of the tired hand and shake it out; if the tired hand is on a crimp or sloper it says to move to a bigger hold (its own once).

### F4 Smoothness (owner 2026-12-14: "ปรับเรื่องความสมูท")
- **Any frame rate:** smoothing is `damp(k, dt)` (`core/ease.js`: what `min(1, dt*k)` did at 60 Hz); `spring()` where the target itself can step. Nothing eases by a fixed share per frame.
- **Camera changing hands** (`render/glide.js`, wired at the end of `islandMain.js`): walk, Look, summit view, rappel, kayak, rowboat, inspect and photo ease from the picture last shown (0.5 to 2.4 s by distance, a slight rise on long ones). A climb, its fall and a belay swing from where the camera is by themselves (the belay swing is longer from far, up to 2.4 s). Under a full fade, or further than 60 m (a warp), it cuts. A new camera needs its name in `camWho`.
- **Walk camera:** stepping round or over an obstacle and pulling in are on springs; the turn after the hero builds up and dies down.
- **Climb camera:** pulling back (both hands off, a lead face) and the fall's focus are on springs.
- **Body and hands:** the arms' pull on the hips is eased (at most 3.5 m/s); a hand goes onto a hold on a curve, at most 6 cm off the rock; a free arm picks up speed and brakes; the ragdoll is drawn between its 60 Hz steps; rappelling into walking settles over 0.4 s.

### Tall routes (owner 2026-12-04: "เอาหมดเลย" to all three)
Order after L1b. All reuse L1 (rope, clip, fall, Take/Lower, onsight/flash/redpoint, French + YDS).
- **L4 Back mountain, long single pitch:** 2-4 routes 25-30 m on the big karst behind camp (60 m rope, lower off). Near the route, only a strip of the face around the line is built at climbing detail (about 6 m wide, built when the player walks up, the rest stays the low backdrop). A mid-route no-hands rest ledge on most lines. Camera pulls further back the higher you go; the sea view opens up at the top.
- **L5 Multi-pitch:** one 2-3 pitch route to a summit ledge on the back mountain. Each pitch ends at a two-bolt belay ledge: clip in, Nok (or the L2 NPC) climbs up after you (short animation), swap, next pitch. Top: summit view moment, then abseil in steps (simple guided descent, no hand control). Falls on pitch 2+ are caught from the ledge belay.
- **L6 Overhang and roof lead:** routes of 30-90 deg and a horizontal roof (Drip Cave mouth and an overhung face). New: clipping while under the roof (free hand reach 0.6 m), the rope hangs out from the wall, a fall swings out into air (no wall hit), lowering off a roof leaves you hanging in space: Nok "steers" you back with the rope (short animation). Heel/toe hooks and the G14 cut loose rule matter most here; pump angle factor as now.
- Budget: L3 per scene stands (hub 100 calls / 120k tris, lead zone 70 / 110k); JS 300 KB gzip (owner raised from 280 on 2026-12-04; main 279.31 after L1b). L4 reuses the L1b route builder (`world/gen/leadRoute.js`).

### Two players: play with a friend (owner 2026-12-15, card M1; replaces the 2026-12-04 design talk)
- **What:** two on the island. One climbs a lead line, the friend belays it with the same controls as belaying Nok (B1c). No account, no personal data: a room of two by a 5-letter code (no I, L, O, 0, 1), a name of at most 16 characters chosen there.
- **Where:** journal (map page) > "Play with a friend" / "เล่นกับเพื่อน". Shown only where there is a way to connect. The two-player code loads on that press.
- **At the line:** one presses Climb; the other presses the second pill, which now reads "Belay <name>" (also on the face's sign). Pressed early, it waits until the climber starts that line (walk off and it stops waiting).
- **Who owns what:** the climber's machine owns their body and asks (the pull for a clip, T "Take!", X "Lower me!"); the belayer's machine owns the rope (slack, lowering speed, brake) and judges the catch. Same world seed on both, so only actions cross.
- **Sync:** one snapshot each way 15 times a second (body as 15 joints in cm, plus the climb or the rope). Walking or standing, the other body is shown where it is now (carried on by the hips' speed, corrections eased). A climber is shown as they were a moment ago (the line's time + 0.12 s, at most 0.28 s), between two snapshots, so what the belayer judges is where they really were; a fall of theirs runs on that same clock. A jump in the body is stepped, never slid (the sender sends it at once). State, not events, so a lost packet costs nothing.
- **Differences from Nok:** a friend's climb is not written in Nok's journal notes and tires nobody; a tight rope does not stop a friend's hands (the rope shows red, and a clip waits for the pull; left 6 s they drag it through).
- **Silence or leaving:** nothing waits. The climber keeps climbing and Nok takes the rope (she comes to the line; anyone waiting at the anchor is lowered); the belayer's belay just ends. One line says which.
- **Safety:** everything from the other machine is rebuilt field by field with type and range checks (`src/net/protocol.js`); names are written with textContent only.
- **Transport:** swappable (`src/net/transport.js`, `open({op, code, on}) -> {send, close}`); nothing above it knows which. Two now:
  - `vite`: the dev server's own WebSocket (`scripts/netRelay.mjs`), a room of two by the 5-letter code: both reach the same dev server (the same Wi-Fi). Only under `npm run dev`.
  - `p2p` (M1b, owner 2026-12-15: "เล่นคนละ Wi-Fi", chose a straight link between the two machines): a WebRTC data channel, no server of ours, no account, no TURN. The claude.ai artifact room is **not** used: someone who opens the public link cannot join one. This is the transport of the testers' link and works across two networks.
- **Far away (p2p), what the player does:** "Your friend is somewhere else" (the panel remembers it; under the dev server there is also "same Wi-Fi") > A: **Make an invite**, copy the box, send it in any chat > B: paste it under "Or paste the invite you got", **Join**, copy the reply, send it back > A: paste under "Their reply", **Connect**. Then the same as a room: names, belay pills, everything of M1. A wrong paste says "That code does not look right" and changes nothing; the line can be left at any time. No English-only jargon on screen (no SDP, ICE, WebRTC), the panel is in Thai and English.
- **The codes** (`src/net/p2p.js`): not the browser's SDP text but what the link needs of it: the address check's two secrets, the DTLS fingerprint, up to 6 addresses (those seen from outside first, a name only the same network can look up last), as bytes with a check, in base64url: about 100-160 characters (limit 600), versions byte, canonical spelling only. The other browser builds the SDP again from it. A pasted code is a stranger's text: at most 1500 characters, decoded in a try, rejected on a wrong check, kind (invite/reply), shape or spelling; nothing from it reaches the page as markup.
- **The link:** public STUN only (`stun.l.google.com:19302`, `stun.cloudflare.com:3478`: nothing stored, no sign-up). The addresses are collected before the code is made (up to 5 s), so the code is made once, not trickled. Two channels agreed beforehand: a lossy unordered one (`maxRetransmits: 0`) for snapshots and pings, a reliable one for hi/bye. Not linked 15 s after both codes are in: "These two networks cannot connect straight to each other. Try another network (for example Wi-Fi on one side and phone data on the other). Nok can still belay you." and nothing else changes (Nok stays the belayer). With no TURN, two networks that both refuse direct links (some strict company or hotel networks, some carrier networks) cannot play together: said, not hidden.
- **The button** shows where there is `RTCPeerConnection` (`netAvailable()` in `net/available.js`, one line in the start bundle) or the dev server. The p2p code and the panel are in the same lazy chunk as `friend.js`: the start bundle grows by 0.7 KB.

### Owner 2026-12-09: focus and what is off
- **PC only for now:** design, checks and screenshots target desktop (mouse + keyboard) at 1180x820 and 1920x1080. Touch and phone sizes are no longer pass criteria; don't break them on purpose, but don't spend on them. C2 (real touch session) is parked.
- **Not now:** N1 (Nok as coach), E1 (small wall events), roguelike (daily crag, random trips). Sound stays off.

### B1 Play as the belayer (owner 2026-12-09)
You belay Nok on a lead route. A quiet, skill-based way to spend a slot, and the way to learn a route before you try it. Desktop controls.
- **Start:** at the foot of any lead route where Nok can go (L1b / L4 / L1d / L6 lines), a second pill "Belay Nok" (key B) next to "Climb". Nok ties in and climbs; the hero stands at the belay spot with the rope in the device. Nok climbs the line with the same climber logic and route driver the checks use (`scripts/climbDriver.js` beta, practised pace), drawn with the shared rig; she can fall at the crux (seeded chance by grade: 6a 5 %, 6c 20 %, 7b 40 %, at most one fall a climb).
- **Rope:** the rope (`climb/rope.js`) goes from the device to Nok's last clip to Nok. Slack = rope paid out minus rope needed. W / wheel up = take in, S / wheel down = pay out (about 1.2 m/s held). One small slack mark in the HUD (three zones: tight / good / too much), nothing else (C3: at most 2 HUD items).
- **Clipping:** Nok calls "Clipping!" and pulls ~1 m up; pay out within 1.5 s or she is short-roped: she waits and calls "Slack!", her pump rises a little. If you do nothing for 6 s she pulls it herself with a sigh. No fail state.
- **Too tight** while she moves up: she is tugged ("Not so tight!") and slows down.
- **Catch:** when she falls, press Space within 0.4 s of the fall = soft catch (the hero hops a little, Nok swings in gently). Late, or Space held early = hard catch (she bumps the wall, "Ouch. Softer next time."). More slack = longer fall. Never a ground fall: the rope always stops her at least 1 m above the ground, with a scared line from her.
- **Take and lower:** "Take!" = take in until tight and hold; she rests then goes on. At the anchor "Lower me!": hold S to lower; over 2 m/s she says "Easy!". She lands at the foot, unties, and the belay ends.
- **Why do it:** every hold Nok uses becomes learned at stage 1 on that route for you (G13c), as if you had seen it from the ground; the journal notes "Belayed Nok on <route>" with good / short-rope / catch counts. A clean belay (0 short-ropes, soft catches) gives one thanks line from Nok. No XP.
- **Camera:** behind and below the belayer, looking up the line, keeping Nok and the last clip in frame; mouse drag orbits as in walk.
- **Pass (scripted, `scripts/b1Checks.js`, 1180x820 and 1920x1080):** a good scripted belay on one L6 line and one wall line: Nok sends, 0 short-ropes; a lazy belay (no input) still ends (she pulls slack), no stall; forced falls with on-time vs late catch: drop distance and wall hit differ as above; no ground fall from any bolt with max slack; lower lands on the spot; route holds learned after; HUD at most 2 items, nothing over Nok; budgets (hub 100 / 120k, sector 70 / 110k, JS <= 320 KB); 0 errors; existing L1 / L1b / L4 / L1c / L6 / P1 / W1 checks unchanged.

## New lines and rock (owner 2026-12-09: "เอาหมดเลย" to all 9 ideas from a route-bolting documentary; mechanics only)
Source: a public video of a pro bolting a new hard sport line, finding where the holds really are, dealing with seeping rock, then sending. We take only mechanics. Never use the climber's, route's or crag's names, words or places. Rules that stand: no new climbing systems are dispatched until C1-C3 are merged (owner 2026-12-09); sound off, so nothing here makes sound; PC first (1180x820 and 1920x1080, mouse + keyboard); L1c (all lead faces built once at load, no runtime re-merge) and L1d (holds on the natural karst); budgets hub 100 calls / 120k tris, sector 70 / 110k, JS <= 320 KB. Numbers in `src/config.js` (`K.fa`, `K.knee`, `K.wet`).

| card | level | scope | depends |
|---|---|---|---|
| F1 | 2 | open a new line: abseil, feel for holds, place bolts, first ascent, name it | L1d, C1-C3 |
| K1 | 2 | kneebar rest + leg pump + kneepads | L6, C1-C3 |
| W1b | 1 (with W1) | rain days, seeping holds that dry slowly, sun by face aspect | W1 |
| P1b | 2 | section grades, crux style, redpoint crux on the topo | P1 |
| G15c | 2 | weakness: falls counted by hold type, Nok suggests training | G15b |
| P2b | 2 | grip styles on one hold (merged into P2) | P2 |
| Y1 | 2 | cheer near the top (text bubbles, no sound) | L1 |
| V1 | 2 | summit view reveals unexplored crags on the map | L4 (L5 when built) |

### F1 Open a new line (first ascent)
- **Open faces:** 3 fixed spots on natural karst (ring 1, back mountain 1, Drip Cave edge 1) are unbolted. Each has a seeded line built at load like every L1c face (holds invisible at stage 0, as G13c), but no bolts, no sign, no topo line. A small "unclimbed" chalk arrow at the top lip, reached by a path to the top. Unlocks after the first lead send (C1 list).
- **Abseil and explore:** at the lip, "Rap in" (R): the hero hangs on a fixed rope and moves down / up with W / S, left / right on the face within 2.5 m of the rope. Hands feel holds by the G13c rules; a found hold goes to stage 1 and gets the player's own chalk. No pump on the rope.
- **Bolting:** while hanging, B places a bolt at the hand spot (1.5 s drill animation, no sound). 14 bolts per face (enough for the line + 3 spare); a bolt can be pulled back with B on it (3 s). Bolts are drawn from a preallocated instanced mesh per open face (no merge at runtime, L1c). The line's real holds may wander away from the straight way down (generator rule: at least one 1.5 m traverse), so a player who bolts before exploring wastes bolts, as in the video. An anchor goes at the top automatically when the first bolt is placed.
- **Check:** "Done bolting" validates: every bolt within 2.0 m of the next and each within 0.9 m reach of a found hold on the line; a gap gives Nok's line "There's a run-out between bolt 4 and 5" and the face stays open.
- **First ascent:** a lead send (L1 rules) of the bolted line = first ascent. A naming card opens (text field, 24 chars, plain text, EN or TH), plus the grade measured by the force sim (G6a / G16). The name goes on a new sign at the foot, the journal and the map page, with "FA <date>". Renaming later from the journal is allowed.
- **Save:** `save.fa[faceId] = {bolts: [[u,v]...], name, grade, date}`. Bolt positions are the player's; the holds stay the seeded ones.
- **Pass (scripted, 1180x820 and 1920x1080):** rap in, find all line holds, place bolts, pass the check, send, name; a bad bolt plan fails the check with the bolt numbers; reload keeps bolts and name; budgets unchanged with all 3 faces fully bolted; 0 errors.

### K1 Kneebar rest
- **Knee spots:** on faces over 25 deg and tufas, the generator marks knee spots (a hold above a foothold at 0.45-0.60 m, the shin between them). 1-2 per L6 line and per steep route; none on slabs. Invisible like holds until found.
- **Placing:** drag the knee (a new grab point on the shin in the G14c ring set: touch-down nearest the knee picks it) into a spot; it snaps within 0.12 m. The pose locks the shin between foot and the hold above.
- **Effect:** with a kneebar set, both hands may let go without falling; arm pump -12/s per free hand, core +4/s. A new **leg pump** 0-100 for that leg: +6/s while barred; at 100 the knee slips (the leg drops, the arms must hold). Switching to the other knee (if a spot is in reach) resets the timer for that leg. Leg pump drains -8/s off the bar.
- **Kneepads:** a camp item (on the gear rack beside the shoes, G5 style). With pads: leg pump +3.5/s instead of +6, the snap radius 0.16 m. The hero wears them on lead routes over 25 deg automatically once owned (found at camp after the first L6 send).
- **Body shows it (C3):** the barred leg trembles from 60, no bar unless leg pump > 80.
- **Pass:** a scripted L6 climb uses one kneebar: arm pump falls as above; the knee slips at 100; pads change the rate; no new draw calls except the pads (merged into the hero rig mesh).

### W1b Rain, seeping holds and face aspect (part of W1)
- **Rain:** W1's day roll gets rain: 1 in-game day in 6 (never two in a row). On a rain day nobody climbs: lead walls show wet dark streaks, Nok says "Rest day. Rock's soaking." Boulder overhangs in the Drip Cave stay dry.
- **Seeping:** after rain each hold gets a wet count in in-game days by place: top-out and jug 1, crimps/slopers/pinches 2, pockets and tufas 3-5 (seeded per hold; holds under a roof +1). A wet hold shows a dark stain and a shine on found holds; grip radius x0.7, pump x1.5, slopers and smears always slip, f for that hold 0.6. The stain shrinks each slot as it dries.
- **Dry a hold:** while a hand is free next to a damp hold (wet count 1), "Towel" (T, 2 s) makes it dry for that try only. Fully wet holds cannot be dried. No fans or blowers.
- **Ethics line:** the first time the player grips a wet hold on lead, Nok: "Wet limestone can snap. Wait for it." No hold ever breaks.
- **Face aspect:** replace W1's flat "shade faces -4 C" with sun by aspect and slot: a face facing east is in sun in the morning (+5 C), in shade in the afternoon (-4 C); west the other way round; north always shade; Drip Cave inside always shade. The forecast in the journal shows which zones are in shade per slot (small sun / shade marks on the map).
- **Pass:** a seeded rain day and the 5 days after give the listed wet counts; damp hold + towel acts dry for one try; east and west faces swap friction between morning and afternoon; 0 draw calls added (stains are a vertex attribute on the hold mesh, L1c).

### P1b Section grades and the redpoint crux (part of P1)
- Each P1 section gets a grade from the force sim as if it were a boulder ("~V7"), and a style word from its holds and angle: power (big moves, deadpoints), fingers (crimps, pockets), slopey, steep (over 30 deg, hooks), endurance (long, no rest). Shown in the journal topo next to the section bracket and in Look.
- **Redpoint crux:** the hardest move in the last third of the route, measured with the pump the climber would have when reaching it at practised pace (not the hardest move alone). Marked "RP" on the topo once the player has reached that section once.
- **Pass:** for 3 seeded lead routes the section grades and the RP mark are stable on reload; TH and EN text.

### G15c Weakness
- The save counts falls and pops by the hold type the hand was on (`save.falls[type]`). When one type has at least 5 falls and twice the next type, Nok (once per in-game day, at camp) names it: "Underclings keep spitting you off. The board in camp helps." 
- The G15b training at camp gets a focus for that type: one session with focus gives +50 % XP to the matching attribute (undercling/crimp/pinch -> finger strength, sloper -> route reading + flexibility, pocket -> finger strength).
- Journal climber page: a small hand-drawn bar of falls by hold type.

### P2b Grip styles (merged into P2)
- Crimps, pinches and underclings have 2-3 grip styles: open hand (pump x1.0, safer on wet / greasy rock, f effect x0.7), full crimp (pump x0.85, crimp pop time +1 s, f effect x1.3, adds to tendon fatigue), thumb catch (P2's hidden extra, when found). 
- Desktop: the mouse wheel while the hand grips cycles styles (it already rotates through grip slots, G13); the hand pose changes. A small style word shows by the hand for 1 s after a change.
- **Pass:** the pump and pop numbers per style measured on one crimp; wheel cycles in order.

### Y1 Cheer near the top
- On a lead route, when pump > 85 and the anchor is 3 holds or fewer away, the nearest NPC (belayer or a passer-by) shouts in a speech bubble ("Go! Go! You've got it!"), once per try. That gives core +5 once. Text only (sound off). Written in our own words; separate from N1, which stays off.

### V1 View from the top
- At the top of a back-mountain route (L4; L5 summit once built) the C5 1.5 s look-out turns toward 1-2 unexplored crags in the distance (drawn in the existing far backdrop). On the first such top-out, the map page gets a faint pencil outline "unexplored" for them with a "?" label. They are a promise for later sectors; nothing to walk to yet.
- **Pass:** the map outline appears after the first back-mountain top-out and stays after reload; no new meshes in the scene.

### B1b Belay by watching Nok (owner 2026-12-09, replaces B1's controls)
Owner played B1: the player is locked to the slack gauge and key hints instead of watching the climber, which is the opposite of real belaying. Every cue must come from Nok's body and the rope in the world.
- **No belay HUD:** remove the slack mark (`#belaymark`) and key hints. Nok's calls are speech bubbles next to her (the existing bubble style), not a bar at the bottom. The only screen text allowed is the first-time hint (one line, once per save, fades after 4 s).
- **Slack is the real rope:** the rope from the device to the first draw is drawn with its real sag: tight = straight, good = a small belly, too much = a big loop near the ground. Tune the rope drawing so the three states read clearly at 1180x820 and 1920x1080.
- **Auto take-in:** while Nok moves up between clips, the belayer takes in by itself (keeps the good belly). The player acts only at the moments that matter.
- **Clip cue:** before a clip Nok clearly reaches down to her tie-in, grabs rope and pulls it up (visible pose, about 0.6 s before she needs it). Hold the left mouse button = pay out (1.2 m/s); release when she has clipped. Too slow = short-rope as before (she waits, "Slack!"); paying out much too long = big loop, longer fall.
- **Fall cue:** about 0.5 s before her seeded fall she shows it: a foot slips, the body swings out, the hand on the hold shakes. A click (left button) within the window after the fall starts = soft catch; late or too early = hard catch. Same drop / wall rules as B1.
- **Take / lower:** "Take!" = auto take-in until tight. At the anchor "Lower me!": hold the left button to lower, release to stop; over 2 m/s she says "Easy!".
- **Camera follows Nok:** frames Nok and the rope down to the belayer automatically; right-drag (or drag) orbits, and it eases back to Nok 1.5 s after you let go. If Nok is off screen, you can miss her cues (no warning).
- **Keyboard stays as a fallback** (S hold = pay out / lower, Space = catch, Esc = stop) but is never shown on screen.
- Unchanged: no fail state, never a ground fall, learned holds, the journal note, budgets.
- **Pass (`scripts/b1Checks.js` updated, 1180x820 and 1920x1080):** HUD while belaying = 0 items except Nok's bubble (and the one-time hint); the clip reach pose starts >= 0.5 s before short-rope would count; fall telegraph >= 0.4 s before the drop; a scripted "watching" belay using only those visible cues (pose / telegraph state, not internal timers) gets 0 short-ropes and soft catches on one wall line and one cave line; rope sag differs clearly between tight / good / loop (measured sag depth); auto take-in keeps slack in the good band while she climbs with no input; lazy belay still ends; no ground fall; all existing checks unchanged; 0 errors; JS <= 320 KB.

## เรื่องหลัก: สมุดมีเจ้าของ (เจ้าของ 2026-12-09 "ทำเลย ภาษาไทย" · การ์ด S1a / S1b)
ที่มา: docs/BRAINSTORM.md ข้อ 2 · ไม่ใช่ระบบปีนใหม่ เป็นเนื้อหา (สมุด บันทึก บทพูด ของหนึ่งชิ้น) ใช้ระบบที่มีอยู่แล้ว
กฎที่คงไว้: ไม่มีเสียง · ไม่มีภาพพื้นผิวใหม่ · เน้นคอม (1180x820 และ 1920x1080) · งบ hub 100 calls / 120k tris, โซน 70 / 110k, JS <= 320 KB · ข้อความ EN + TH ทุกบรรทัด · ตัวเลขอยู่ที่ `src/config.js` `K.story` · ห้ามใช้ชื่อคน เส้น สถานที่จริง

**แก่นเรื่อง:** ผู้เล่นมาถึงอ่าวเป็นคนแปลกหน้า ได้สมุด topo เก่าของคนที่เคยเปิดเส้นในอ่าวนี้ เส้นดินสอ ชอล์กเก่า เกรดที่เขียนมือ และโน้ตข้างหน้ากระดาษ เป็นของเขา สุดท้ายมีเส้นหนึ่งที่เขาติดหมุดไว้ครึ่งทางแล้วไม่เคยปีนจบ ผู้เล่นปีนมันจบ แล้วเขียนชื่อลงในสมุดเล่มเดียวกัน สมุดกลายเป็นของสองคน เกมยังเล่นต่อได้หลังจากนั้น

**เจ้าของสมุด (ชื่อชั่วคราว "เพียร" / "Pian" รอเจ้าของยืนยัน):** นักปีนรุ่นเก่า แต่งขึ้นเอง ไม่ใช่คนจริง ไม่บอกเพศ อายุ หรือหน้าตา เคยอยู่ที่อ่าวหลายฤดู เปิดเส้นแรก ๆ ส่วนใหญ่ ตอนนี้ไม่อยู่แล้ว (ย้ายไปเมือง ยังมีชีวิต สบายดี) ไม่ปรากฏตัวในเกม รู้จักผ่านลายมือ คำพูดของลุงแดงกับนก และโปสการ์ดตอนจบเท่านั้น

| การ์ด | ระดับ | ขอบเขต | ขึ้นกับ |
|---|---|---|---|
| S1a | 1 | สมุดของเพียร: นกให้สมุดวันแรก · โน้ต 12 ข้อ · เกรดที่ขีดฆ่า · บทลุงแดงกับนก · กล่องสังกะสีที่แคมป์ · หน้า "เพียร" ในสมุด | C1 รวมแล้ว (ใช้วันแรกและจังหวะปลดล็อกของ C1) |
| S1b | 2 | เส้นที่ค้าง: หน้าผาเปิดที่ 4 มีหมุดสนิมของเพียรครึ่งทาง · เปลี่ยนหมุด · เปิดส่วนบน · ปีน FA · ตั้งชื่อ · โปสการ์ด | S1a, F1 |

### S1a สมุดของเพียร
- **วันแรก:** เซฟใหม่ ตอนเดินเข้าใกล้นกครั้งแรก นกยื่นสมุดให้ (บทพูด 2 บรรทัด เช่น "เจอเล่มนี้ในเพิง ไม่มีใครใช้แล้ว" / "เส้นดินสอในนั้นแม่นกว่าป้ายอีก") ปุ่มสมุดขึ้นหลังจากนั้น (ก่อนหน้านั้นปุ่มสมุดไม่แสดง) ปกสมุดมีลายมือ "เพียร" จาง ๆ
- **ลายมือสองแบบ:** ของเพียร = ดินสอเทาอ่อน เอียง (เส้นทาง เกรดเดิม โน้ต) · ของผู้เล่น = ดินสอเข้ม ตั้งตรง (ติ๊ก beta ของตัวเอง high point วันที่) ใช้ `ui/ink.js` ที่มีอยู่ ไม่ใช้ฟอนต์ใหม่
- **โน้ต 12 ข้อ (ยาวไม่เกิน 2 บรรทัด EN + TH):** มีอยู่ในสมุดตั้งแต่แรกแต่ "สังเกตเห็น" เมื่อถึงเงื่อนไข จุดเล็กสีดินสอขึ้นที่ปุ่มสมุด 1 ครั้ง (ไม่มีป๊อปอัป) โน้ตอยู่ที่หน้าที่เกี่ยวข้อง และรวมไว้ที่หน้า "เพียร"
  1-3. เข้าแต่ละโซน (สวนหินย้อย หาดเปลือกหอย ถ้ำหยดน้ำ) ครั้งแรก: โน้ตที่หน้าแผนที่ของโซนนั้น
  4. ปีนจบ 3 เส้นแรก (พร้อมจังหวะปลดล็อกเท้าของ C1)
  5. ปีนจบ classic ของโซนใดก็ได้ครั้งแรก (C6)
  6. ปีนลีดจบครั้งแรก
  7. ทำ high point ครั้งแรกในเส้น project (P1)
  8. วันฝนแรก หรือวันพักแรก (W1b / G15)
  9. บีเลย์นกครั้งแรก (B1 / B1b)
  10. ยอดภูเขาหลังแคมป์ครั้งแรก (V1)
  11. เจอเส้นที่เกรดของเพียรถูกขีดฆ่า (ดูข้อถัดไป) แล้วปีนจบ
  12. เปิดกล่องสังกะสีที่แคมป์ (ดูข้อถัดไป)
  ตัวอย่างน้ำเสียง (หัวหน้าร่าง ห้ามลอกจากที่อื่น): "มีนาคมเปียก อย่าแตะรูนี้" · "ลุงแดงเรียกก้อนนี้ว่าควายนอน ฉันว่าเหมือนกาน้ำ" · "ปีนตอนเช้า ก่อนแดดมาถึงหน้านี้"
- **เกรดที่ขีดฆ่า:** 3 เส้นในอ่าวมีเกรดของเพียรเขียนไว้แล้วถูกขีดฆ่าแก้ (เช่น "6a ~~6a+~~") เกรดจริงยังมาจากการวัดของเกม เกรดของเพียรเป็นแค่ประวัติ ไม่มีผลต่อการเล่น
- **กล่องสังกะสี:** ของชิ้นเดียวข้างเต็นท์ เปิดด้วย E: หมุดสนิมหนึ่งตัว กับถุงชอล์กเก่า (ภาพนิ่งในหน้า "เพียร" วาดเส้นแบบ topo ไม่ใช่โมเดลใหม่) ตัวกล่องต้องรวมเข้า mesh ของในแคมป์ที่มีอยู่ (ไม่เพิ่ม draw call)
- **บทลุงแดงและนก:** ลุงแดง 3 บรรทัด เมื่อเจอโน้ตครบ 3 / 6 / 9 ข้อ (เพียรมาเมื่อไร ทำไมตั้งชื่อหินตามที่เห็นจากเรือ เพียรเคยลองเส้นหนึ่งหลังภูเขาหลายฤดู) · นก 2 บรรทัด (ตอนให้สมุด และเมื่อครบ 12) แต่ละบรรทัดพูดครั้งเดียวต่อเซฟ
- **หน้า "เพียร" ในสมุด:** หน้าก่อนหน้านักปีน แสดงโน้ตที่เจอแล้ว ตามลำดับที่เจอ ช่องที่ยังไม่เจอเป็นเส้นดินสอว่าง "x / 12" มุมล่าง หน้าสุดท้ายเป็น topo ครึ่งเส้นของเส้นที่ค้าง (S1b) เห็นเมื่อเจอโน้ตครบ 8 ข้อ
- **เซฟ:** `save.story = {book: date, notes: {id: date}, box: bool, lines: {id: true}}` · เซฟเก่า: ได้สมุดทันที (นกพูดบรรทัดให้สมุดเมื่อเจอครั้งถัดไป) และโน้ตที่เงื่อนไขผ่านแล้ว (นับจาก ticks, lead sends, P1, B1 ในเซฟ) ขึ้นพร้อมกัน ไม่มีจุดซ้ำ
- **ปลดล็อกทุกอย่าง (C1):** ไม่ข้ามเรื่อง โน้ตยังขึ้นตามเงื่อนไขจริง
- **เกณฑ์ผ่าน (สคริปต์ `scripts/s1aChecks.js` ที่ 1180x820 และ 1920x1080, TH และ EN):** เซฟใหม่ไม่มีปุ่มสมุดจนนกให้ · ทำเงื่อนไขทั้ง 12 ด้วยสคริปต์ ทุกข้อขึ้นครั้งเดียว อยู่ถูกหน้า · โหลดใหม่ยังอยู่ · เซฟเก่าทดสอบ 2 ชุดได้โน้ตย้อนหลังถูกจำนวน · บทลุงแดงขึ้นที่ 3/6/9 ครั้งเดียว · หน้า "เพียร" แสดง x/12 ถูก · draw call hub ไม่เพิ่ม · JS <= 320 KB · 0 error · ภาพหน้าสมุด TH/EN ทั้งสองขนาด

### S1b เส้นที่ค้าง
- **ที่:** หน้าผาเปิดที่ 4 ตามกฎ F1 บนภูเขาหลังแคมป์ (ฝั่งที่มองไม่เห็นจากแคมป์) เส้นจากตัวสร้างแบบ L1c/L1d เป้าเกรด 6c-7a (วัดจากแรง) ยาวราว 18-22 ม. มีหิ้งพัก 1 จุด
- **ของเพียร:** หมุดเก่า 5 ตัวถึงราวครึ่งผา สีสนิม (สีต่อ instance ของ mesh หมุด F1 ไม่เพิ่ม draw call) ลูกศรชอล์กเก่าที่ขอบบน และโน้ต "ยังไม่จบ" ในหน้า "เพียร"
- **เปิดเมื่อ:** โน้ตครบ 8 ข้อ (S1a) และปีนลีดจบแล้ว ก่อนหน้านั้นเห็นหมุดสนิมจากทางเดินได้ แต่ป้ายเขียน "ถามนก"
- **หมุดสนิม:** นกไม่บีเลย์บนหมุดสนิม ("หมุดพวกนี้อยู่กับลมทะเลมานาน เปลี่ยนก่อน") ตอนโรยตัว (F1) กด B บนหมุดสนิม = เปลี่ยนเป็นหมุดใหม่ 2 วิ ไม่นับในหมุด 14 ตัวของ F1
- **ส่วนบน:** โรยตัวคลำหาจุดจับ ติดหมุด ตรวจ ตามกฎ F1 ทุกข้อ
- **FA:** ปีนลีดจบ = first ascent การ์ดตั้งชื่อเปิดพร้อมชื่อที่เพียรเขียนไว้ถูกขีดฆ่า (ชื่อชั่วคราว รอเจ้าของ) ผู้เล่นใช้ชื่อเดิมหรือเขียนใหม่ได้ ป้าย สมุด แผนที่ เขียน "FA <ผู้เล่น> <วันที่> · หมุดแรก เพียร"
- **ตอนจบ:** หน้า topo ครึ่งเส้นของเพียรเติมเต็มด้วยเส้นของผู้เล่น (ดินสอสองแบบในภาพเดียว) เช้าวันถัดไปลุงแดงเอาโปสการ์ดจากเพียรมาให้ (บับเบิล 2 บรรทัด + หน้าโปสการ์ดในสมุด) ไม่มีเครดิต ไม่ตัดฉาก เล่นต่อได้ สมุดได้หน้าว่าง "เล่ม 2" ไว้รับเส้น FA ของผู้เล่นเอง (หน้าผาเปิด F1 อีก 3 หน้า)
- **เซฟ:** ใช้ `save.fa['s1']` ตามรูปแบบ F1 บวก `rebolted: [ids]` และ `save.story.postcard`
- **เกณฑ์ผ่าน (สคริปต์ 1180x820 และ 1920x1080):** ยังไม่ครบ 8 โน้ตเข้าไม่ได้ · นกไม่บีเลย์ถ้ายังมีหมุดสนิม · เปลี่ยนครบ 5 + เปิดส่วนบน + ผ่านตรวจ + ปีนจบ + ตั้งชื่อ · โหลดใหม่ยังอยู่ · โปสการ์ดขึ้นเช้าถัดไปครั้งเดียว · งบไม่เกิน (hub 100 / 120k, JS <= 320 KB) · 0 error · ภาพตอนจบ TH/EN

### B1c Belay with action keys (owner 2026-12-09, replaces B1b's controls)
Owner played B1b: too easy, no mechanic. Keep B1b's "watch Nok" world cues (no gauge, rope sag in the world, reach pose, fall telegraph, bubbles by Nok, camera on Nok), and give the belayer real actions with timing and consequences. Keyboard only, so the mouse stays free (a later two-player mode on one PC is possible, but the owner said not now).
- **Keys:** S hold = pay out (1.2 m/s). W hold = take in (1.2 m/s). Space hold = brake / lock (the rope cannot run while held). Shift tap = hop for a soft catch. Esc = stop. Nothing is automatic any more: no auto take-in, no self-lowering.
- **Climbing up:** as Nok climbs, rope is needed; the belayer must take in the spare (W) to keep a small belly, and pay out (S) when she moves fast or clips. Too much rope in the system shows as a growing loop on the ground.
- **Clip:** "Clipping!" + the reach pose: pay out ~1 m in time. Too slow = short-rope: she can't make the clip, pump +15, and on a second short-rope in a row she may come off (seeded, 40 %).
- **"Watch me!":** Nok says it before the crux; a hint to keep the belly small and the brake hand ready. No input needed.
- **Fall:** telegraph as B1b, then she drops. Space must be held when the rope comes tight, else the rope runs: she drops 1.5 m more before the device locks by itself (never a ground fall, B1 margin stays). Shift tapped in the 0.3 s before the rope comes tight (with Space held) = soft catch; no hop = normal catch; Shift too early = the hero hops for nothing (normal catch). Too much slack = longer fall; a fall with the hips under 2 m from the ground = "near deck" (Nok scared).
- **"Take!":** take in until tight (W), then hold Space: Nok rests while Space is held; letting go drops her a little and she calls "Take!" again.
- **Lower:** at the anchor "Lower me!": hold Space and feed with S: lowering speed = S held (0.8 m/s) or Space released while S held (fast, over 2 m/s = "Easy!" and counts against you). Letting go of both = she stops (brake hand assumed).
- **Belay rating** at the end, shown in Nok's last bubble and in the journal note: Great / OK / Scary, from short-ropes, catch quality, near-decks, lower speed. Learned holds: Great = all she used, OK = 2 in 3, Scary = 1 in 3. Scary = Nok says she is done for today (no more belays for her until the next slot).
- No fail state beyond that, no injury, never a ground fall.
- **Pass (`scripts/b1Checks.js` updated, 1180x820 and 1920x1080):** HUD as B1b (0 items but her bubble and the one-time key hint); a scripted good belayer using only visible cues gets Great on one wall and one cave line; no input at all ends safely (she sets herself down after 20 s at the anchor, rating Scary); each mistake gives its consequence (short-rope pump and seeded fall, no-brake extra 1.5 m, early / late / right Shift, near deck, fast lower); never a ground fall from any clip with max slack; rating table and learned-hold share; existing suites unchanged; 0 errors; JS <= 320 KB.

### B1d Quick-time prompts by Nok (owner 2026-12-09, on top of B1c)
Owner asked for QTE at belay moments (brake, catch). Keep the eyes on Nok: prompts sit by her body, never at screen edges or centre.
- **Where:** a small inked key cap (the letter, our pebble style) next to Nok's hips, or a ring round her. Nothing else on screen changes.
- **Clip:** when the reach pose starts, an "S" cap shows by her; it fills while S is held and goes away when she has clipped.
- **Fall:** when the telegraph starts, a "Space" cap shows; it turns solid while Space is held.
- **Soft catch:** as the rope is about to come tight, a ring closes onto Nok over 0.6 s; tap Shift when the ring meets her outline (the B1c 0.3 s window, centred on the meeting). Hit = "Perfect!" in her bubble and a soft catch; early / late = normal catch as B1c.
- **No prompt** for taking in, "Take!" and lowering: those stay read from the rope and her calls.
- **Setting:** the journal settings get "Belay prompts: on / off" (default on). Off = B1c exactly. A Great rating with prompts off adds a small star to the journal note.
- **Tired Nok (B1c follow-up):** after a Scary belay the pill says "Nok is resting" (TH: นกขอพัก) and is greyed until the next slot.
- **Pass (`scripts/b1Checks.js`, 1180x820 and 1920x1080):** prompts appear only at the three moments and always within 120 px of Nok's screen box, never over her; scripted taps on the ring meeting give Perfect and soft catches; off = no prompt and B1c results unchanged; the tired pill; the prompt-off star; existing suites unchanged; 0 errors; JS <= 320 KB.

### M1 Belaying Nok, reworked (owner 2026-12-15, card M1)
- **One climber source:** `climb/belay.js` is the belayer's side only (rope, catch, take, lower, rating, camera, HUD). Who climbs is a "source": Nok (`climb/nokSource.js`) or a friend online (`net/friendSource.js`).
- **Before a clip** she shows it: she sinks a little, looks down to you, and her hand goes under the knot before the rope comes up.
- **Catch, on your body:** a soft catch is a little hop and a step in to the wall; a fall of more than 1.5 m lifts you off your feet (0.2 m per metre past it, at most 0.6 m). Never an injury, never the ground.
- **Choosing the line:** each crag face's sign has a "Belay Nok" button per line (greyed while she rests). The Camp Pillar keeps its pill / key B.
- No new HUD (B1b); sound stays off.

## Deep water solo at Azure (G-I3b2; reworked by D1, owner 2026-12-14: "it looks like plain climbing")
The test for any change here: does it look and play like deep water solo? Water below, rock over you, no rope, and the fall is part of the fun. Mood references only: sea-cliff solo events and sea arches. Never their names, logos or a copy of a real wall.
- **Rock:** four limestone buttresses out of deep water (`world/dwsCliffs.js`, island.json cliffs `shape: "sea"`), no sand under any line. Six of the seven lines average 15° or more past vertical (d6 stays a slab); d5 "Lantern Arch" and d7 "Big Blue" have a roof (45° or more for 2 m or more); a rock arch of our own shape joins the two south buttresses. A dark wet band at the waterline, a white foam ring, two rings lapping out, and darker water under the rock.
- **The ledge** behind the cliffs is cut back (island.json `zones[].ledge`): a rope ladder spur in each bay, nothing under a line.
- **Start:** from the water only. A buoy marks the foot of each line; swim to it (2.4 m/s) and press the pill (or E). From the boat: "Swim to the wall". No walk prompt, no pad, no shoes left behind.
- **Climbing camera:** stands about 5 m back and 2.8 m up, looks just under you, so the sea is always in frame (20% of the screen or more). It picks, per line, a side clear of the sea stacks.
- **The fall:** arms and legs windmill, then feet first with the arms up just before the water (a jump from the top is a star first, and splashes bigger); the camera goes down with you; splash by height, a label "Splash! 14 m" / "ตูม! 14 ม.", bubbles, up with a shake of the head; the highest fall is kept in the journal.
- **Cost:** built in slices while you play (straight through behind the loading card); over `C.dws.lodFar` (90 m) away only a coarse loft of the cliffs is drawn. The chunk is never awaited at the top level of the entry (a built page would hang).
- **Code:** all of it is one lazy chunk (`world/azure.js` → `dwsCliffs.js`, `climb/dws.js`), outside the start JS. A DWS wall carries its own camera (`r.eye`), fall pose (`r.show`) and sea level (`r.sea`).
- **Not built:** side-by-side duel lines against Nok (ask the owner first). No sound.
- **Pass:** `node scripts/d1Checks.mjs`.
