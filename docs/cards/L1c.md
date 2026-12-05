# L1c: routes fixed on the cliff, no streaming (level 0, owner 2026-12-05)
Design: docs/DESIGN.md "L1c Routes fixed on the cliff". Base `main` (e44030a or later: W1 + P1 merged). Read the Logs of L1b, L4, G13b, G13c, W1, P1 (route builder, build on approach, hold pool, reveal shader `rv`, W1 look uniforms, P1 topo marks).
Own: `src/climb/leadRoutes.js`, `src/world/gen/leadFaces.js`, `src/world/gen/leadRoute.js`, `src/world/karst.js`, `src/world/boulders.js` (shadow toggles), the start / loading screen, `src/config.js`. Keep `src/climb/climber.js`, `lead.js` hooks minimal. Do not change routes (same seed = same holds, bolts, grades: L1b hash cfb222d6, L4 hash f9367117), hold rules, friction, project data.
Pass: scripted (`scripts/l1cChecks.js`): after load, walking the whole ring path and round the back mountain (sampled every 0.5 m, camera orbit too) no lead mesh changes `visible`, no geometry is re-merged or disposed, no hold appears / disappears except by learning (count per face constant), no shadow flag toggles; frame-time spikes during the walk measured before (main) and after (report max and 99th percentile ms, headless desktop); load time to first frame before / after. Learning a hold updates it in place (no merge). Budget: hub <= 100 calls and <= 120k tris at every sampled point and on the highest L4 / L1b holds; JS <= 300 KB. L1, L1b (23/23 driver), L4, P1 (topo marks, Start here on lead), W1, G13c, G14c, gauge checks unchanged; HUD overlap 0; 0 errors; build. A short screen capture or a frame strip (6 frames while walking past 3 faces) in docs/cards/shots-l1c/ showing nothing pops.
## Log

2026-12-05, dev, branch `claude/l1c-fixed-b8c1c6` (from 262bc2b). **Stopped before changing the game: the budget cannot hold with everything shown. `src/` is unchanged; no streaming added or removed. The Pass line is not met; no frame strip.** Needs a decision (below). Not merged, not pushed.

Added (measuring only): `scripts/l1cChecks.js` (`__l1c.walk()`: ring + back mountain every 0.5 m with camera orbit, 1255 frames; `__l1c.everything(learned)`), `scripts/l1cLoad.mjs` (load to first frame), one line in `scripts/g7Shot.mjs`. Raw: `shots-l1c/before.txt`.

Measured (headless desktop, 1180x820; no iPad):
| | triangles, max | draw calls, max | walk frames over 120k |
|---|---|---|---|
| main as it is (streaming) | 133.5k | 92 | (not counted) |
| scene with no lead face at all, boulder shadows / holds always on | 118.5k | 84 | 0 |
| every face shown, fresh save | 174.4k | 151 | 613 of 1255 |
| every face shown, every hold learned (full detail) | 531k | 151 | 1209 of 1255 |

- Main walk frame time: p50 5.2 ms, p95 6.4, p99 84.8, max 502.6; 22 frames over 50 ms (faces building on approach).
- Main is already over 120k at one walk point near camp, (6.4, 1.3) facing east (133.5k); the L1 / L1b budget checks do not sample it.
- Load to first frame (built game, median of 5): 1.09 s. Building all 21 faces at once takes 2.6 s more (dev server); after-load time not measured, nothing was built. There is no loading screen yet.
- Lead parts: rock strips 29.5k, bolts + signs + ledges 32.5k, 1216 holds 358.7k (150-410 each). From the west end all 25 strips are in view at once, so frustum culling does not help the worst case.

Estimates (arithmetic on the per-frame counts; no slim mesh built, looks not checked): rock at 45 % and bolts / signs at 20 % of today's triangles, boulders' hidden flush holds left out: peak 126k with no hold learned (20 frames over 120k); every hold at a fixed 12 triangles: 137k; at 24: 151k. Draw calls: each strip has its own chalk material, so all in view is about 110; getting under 100 means merging the strips with the chalk smears in a data texture.

Options (all build everything once, no distance show / hide, no pool):
- **A. Raise the triangle budget to about 155k; holds always a fixed ~24-triangle shape, also while climbing.** No switch at all. Holds look much coarser up close (type reading by shape may suffer).
- **B (dev's pick). As A, and the one route being inspected / climbed shows full holds, switched once at the approach.** Budget about 180k (estimate: a learned L4 route adds up to ~30k). Nothing changes while walking; it is one detail switch, so it needs an OK against "never changes at runtime".
- **C. Stay near 120k:** learned holds are only painted on the rock while walking (no triangles), 3D holds appear on inspect / climb. Slimmed scene peaks ~126k, so about 6k more must come out of the camp scene (simpler fixed shadow casters, outside this card's files).
- Not recommended: build everything at load but keep distance visibility. It removes the build hitches, keeps the popping.

Whichever is chosen: slimmer rock and bolts, merged strips and pads, and about 2.6 s of build behind a new loading screen (longer on a tablet; not measured).

2026-12-05, dev, same branch. **Built after the owner's decision: option C, keep 120k tris and 100 calls.** Not merged, not pushed.

**Built**
- All 21 L1b faces / 2 L4 faces are built once at load behind a loading card (`#load`, one face a frame, then one warm-up frame with everything in it). Streaming deleted: distance show / hide, mesh re-merge, learned-hold pool, shadow toggles. Routes unchanged (hashes cfb222d6 / f9367117).
- `climb/cliff.js` (new): rock strips in a few static meshes, bolts / signs / ledges / ticks in one per chunk, pads in one. On foot no lead hold is drawn: learned chalk is painted on the rock from one texture, rewritten in place. Look / climb draws that one route's 3D holds (the camp lead wall too); leaving puts it back.
- Slimmer so it fits: coarser strips, flat bolt rings, no hanger ring; fixed coarse shadow casters for camp boulders, hub trees and the characters; karst and cloud triangles that never face the camera removed; hold triangles buried in the rock removed (all walls).
- **View culling while looking at / climbing a lead route** (not in the option text): off-picture holds, ground, karst and rock tiles are left out of the index; needed at the top of back1 / back2 (136k without it). Not by distance; on foot every mesh is as built. Picture compared with it on and off at 14 instants (`__l1c.sameImage()`): 0 pixels differ.

**Numbers** (headless Edge, 1180x820; no iPad, no real GPU timing)
| | before (main) | after |
|---|---|---|
| walk, first time after load: p99 / max ms; frames over 50 ms (2 runs) | 89-97 / 534-566; 22 | 14.5-17.9 / 37-40; 0 |
| same walk again in the same page: p99 / max; over 50 ms (2 runs) | 28-38 / 182-283; 6 | 29-46 / 218-443; 6-10 |
| walk triangles / calls, max (fresh and all learned) | 133.5k / 92 | 111.0k / 95 |
| L1b feet / climbing, max | | 111.0k / 94, 84.0k / 46 |
| L4 feet / camp / climbing, max (fresh and learned) | | 108.8k / 84, 107.1k / 85, 111.7k / 71 |
| load to first frame, built game (median of 5, 2 runs) | 1.09-1.12 s | 3.50-3.51 s |
| JS gzip | 292.47 KB | 295.06 KB |

- The second-walk spikes show on both sides, at different places in each run; read as machine / browser noise, not proven.
- Load: +2.4 s, nearly all of it building the faces (21 faces, 70-320 ms each). Longer on a tablet; not measured. Not optimised.
- `__l1c.fixed()`: 499 samples / 1255 frames, 41 cliff meshes and shadow flags of 75 meshes watched: no visibility, geometry, draw range, upload or shadow change, nothing added, removed or disposed. `learning()` and `switching()` pass.
- Frame strip: `shots-l1c/walk-strip-after.jpg` (and `-before`). Before / after pairs: `shots-l1c/compare-*.jpg`.
- Looks differently by design: on foot a learned hold is chalk on the rock, not a shape; all faces are visible from afar.
**Regressions** (base 262bc2b against this branch, same bodies, `Math.random` seeded, headless 1180x820): g2 g9 g12 g12b g13 g13c g14 g14c g15a g16a l1 l1b l4 gauge w1 p1. No page errors either side.
- Identical: g9 g12 g12b g13 g13c g14 g14c g15a g16a. g2: one fall's walk-back time (known jitter). l1: only the budget numbers.
- l1b, l4, gauge, p1: centimetre shifts (bolt gaps, lengths, rope, pump), because holds and bolts sit on the slimmer rock; no new `bad` entry. L1b driver 23/23 on both; L4 drive 2/2; gauges over the climber or a hold: 0. w1: the wall list is longer (every face exists at load); walls in both are equal.
- HUD overlap 0 (g12b, w1; P1 pill and stamp at 1180x820 and 390x844, EN and TH). Build passes. No new packages.

**Not verified**
- Real iPad, touch, GPU frame times, a person playing.
