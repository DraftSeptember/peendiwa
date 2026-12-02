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
- Camera FOV 97 (vertical, landscape); in portrait, hold horizontal >= 70. k starts 0.28.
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
- Drag is **relative**: the pointer delta moves the hand in the wall plane at on-screen 1:1, so the thumb never hides the hand. Left half = left hand, right half = right; simultaneous pointers by pointerId. Desktop: LMB/RMB, contextmenu suppressed.
- On release: nearest hold within 0.28 m of the hand and within reach = grip (snap 0.12 s). Otherwise the hand dangles and can be dragged again. Both hands off > 0.35 s = fall. While dragging, highlight the hold that would grip.
- Start: two hands on start holds. Finish: either hand grips the top hold, the other hand too or 1 s held = complete, mantle fade, tick.
- Stamina 100. Drain/s by hold: jug 1, tufa 2, pocket 2.6, pinch 2.9, sloper 3.2, crimp 3.9. Two hands = average; one hand = x1.3. Angle: x0.6 slab, x(1 + overhang/35). Two hands on jugs/rest and no drag = +10/s. (G2b: tuned for human pace; lead start value was overhang/60, tuned to /35 so hard ends at 5-40 at average pace)
- Feet: nearest foothold/hold 0.55 to 0.95 m below the hips on their side, else smear by raycast; never animate more than one foot at a time.
- Fall: 0 stamina or both hands off = Verlet ragdoll seeded from joints and velocity (15 points, distance constraints, 4 iterations at 60 Hz fixed step, ground + pad + boulder collision, pad bounce). Settles or 2.5 s = get up, back to walk at the marker.

## NPCs and journal
- Nok (chalky, at camp, hints on easy and mid) and Uncle Daeng (hammock by the sea, hint on hard + quest: send any problem, come back). 4 to 6 lines each, reacting to ticks. Within 2.2 m: "..." bubble; tap or E advances; typed on.
- Journal: paper card with 3 problems, grade, hand-drawn topo SVG generated from hold data, attempts, tick date. Stored in save.
