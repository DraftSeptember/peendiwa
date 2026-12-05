# PERF1: frame rate and load time (level 1, owner 2026-12-05)
Owner: "ปรับเรื่องเฟรมเรทและเวลาดาวน์โหลด" after L1c (load 1.1 -> 3.5 s on desktop; walk p99 15-18 ms first walk, 29-46 ms second walk with 218-443 ms spikes; SPEC: 60 fps on iPad). Base `main` (fe01b18 or later). Read the Logs of L1c, L1b, L4, W1, G12 (slim-three in `vite.config.js`), and `docs/workflow/LEAD_QUOTA_RULES.md` L3.
Own: anything needed for speed, keeping looks and behaviour the same: the L1c face build (`climb/cliff.js`, `leadRoutes.js`, `world/gen/*`), renderer setup (pixel ratio cap, shadow map size / update rate, outline and fisheye passes), materials / shaders, per-frame JS work, `vite.config.js` (chunking, minify), `index.html` (loading card, preload), `main.js` start order. Do not change routes (hashes cfb222d6 / f9367117), gameplay numbers or saves.
Goals:
- **Download / load:** time to first playable frame on the built game at least back to about 1.5 s on desktop (was 3.5): e.g. build faces faster (typed arrays, no per-face merge, reuse buffers), cache the built face data (IndexedDB/localStorage keyed by seed + version) so the 2nd load skips it, start walking before far faces finish if nothing pops in view (build the nearest first, far ones in idle time behind the karst), lazy-load code only needed later (lead / journal pages) as separate chunks. Report the gzip of the first chunk and of the whole.
- **Frame rate:** find and fix the second-walk spikes (GC? texture uploads? shadow map rebuild? W1 uniforms?) with a Performance trace; cap device pixel ratio (e.g. 1.5 on tablets / phones, setting to raise), shadow map updates only when the sun or casters move, check outline / fisheye pass cost at 390x844 and 1180x820 with a CPU-throttled profile (4x) as a stand-in for iPad.
Pass: scripted (`scripts/perf1Checks.js` + `scripts/l1cLoad.mjs`): load to first frame (median of 5, cold and warm cache) before / after; ring walk (`__l1c.walk`) first and second walk p50 / p95 / p99 / max ms and frames over 33 ms and 50 ms, before / after, plain and with 4x CPU throttle; draw calls / tris unchanged or lower; `__l1c.fixed()` still passes; picture compare at 14 instants (`__l1c.sameImage`-style) shows no visible change except where a setting is said; L1, L1b, L4, W1, P1, G14c, gauge checks unchanged; 0 errors; JS <= 300 KB gzip total; build. Log with a table of before / after.
## Log

2026-12-05, dev, branch `claude/perf1-733204` (from 3922b84). Built. Not merged, not pushed. No iPad measured; all numbers are headless Edge on this desktop.

**Built**
- Load: the face build spent about half its time ray-casting whole meshes. `climb/rays.js` bins the triangles once and runs the same THREE triangle test. The loading card now yields every 120 ms instead of once a face.
- Second load: `climb/faceCache.js` keeps the 54 face records in IndexedDB (16 MB). It is stamped with the built script's hashed address and world seed, so a new build rebuilds. Written after the game is running. Not player data; any failure just builds. Off on the dev server unless `?facecache`.
- First-walk hitch: the first paper label, the signpost label and the instanced marker shaders are made behind the loading card.
- Touch screens (`pointer: coarse`) draw at pixel ratio 1.5 at most (was 2). Journal button "Picture: smooth / sharp" (EN, TH), saved as new save field `sharp`; shown only where it changes something. Mouse screens unchanged.

**Load, built game, median of 5** (`node scripts/l1cLoad.mjs <dist> 5 cold|warm <cpu>`; browser extensions now off in both, they added about 0.3 s)
| | before | after |
|---|---|---|
| cold (storage cleared), quieter run | 3.20 s | 1.39 s |
| cold, 3 later paired rounds | 3.77 / 3.81 / 4.88 s | 1.67 / 1.65 / 1.71 s |
| second load (cached faces), quieter run | same as cold | 0.57 s |
| second load, 3 later paired rounds | 3.66 / 3.64 / 4.77 s | 0.70 / 0.65 / 0.66 s |
| 4x CPU, cold / second load (1 round) | 20.96 / 20.09 s | 9.13 / 2.53 s |
| JS gzip, one chunk (first = whole) | 295.06 KB | 297.31 KB |

- The later rounds ran while the main checkout's dev server (port 5188, not mine, left running) used about 1.7 CPU cores.
- No lazy chunks: the time goal was met without them. Download size is up 2.25 KB.

**Ring walk** (`__l1c.walk`, 1180x820, dev server, ms; two rounds shown as a / b)
| | p50 | p95 | p99 | max | over 33 | over 50 |
|---|---|---|---|---|---|---|
| plain, 1st walk, before | 6.7 / 6.1 | 9.2 / 7.7 | 13.7 / 8.7 | 22 / 20 | 0 / 0 | 0 / 0 |
| plain, 1st walk, after | 8.2 / 6.1 | 12.9 / 7.8 | 16.2 / 9.8 | 26 / 16 | 0 / 0 | 0 / 0 |
| plain, 2nd walk, before | 7.0 / 6.1 | 9.9 / 9.0 | 11.2 / 12.0 | 55 / 17 | 1 / 0 | 1 / 0 |
| plain, 2nd walk, after | 6.6 / 6.1 | 9.4 / 8.0 | 13.2 / 9.3 | 17 / 23 | 0 / 0 | 0 / 0 |
| 4x CPU, 1st walk, before | 18.8 / 21.1 | 28.8 / 27.2 | 33.5 / 30.3 | 130 / 92 | 13 / 4 | 1 / 1 |
| 4x CPU, 1st walk, after | 19.3 / 20.6 | 29.8 / 25.4 | 36.4 / 28.5 | 80 / 31 | 26 / 0 | 4 / 0 |
| 4x CPU, 2nd walk, before | 18.0 / 19.9 | 27.6 / 26.4 | 30.2 / 30.1 | 50 / 38 | 3 / 2 | 0 / 0 |
| 4x CPU, 2nd walk, after | 20.3 / 20.0 | 26.3 / 24.7 | 28.4 / 26.8 | 49 / 31 | 4 / 0 | 0 / 0 |

- **The 218-443 ms second-walk spikes did not reproduce on the unchanged base** (this and earlier runs today, plain and 4x, with and without browser extensions). Their cause is not found; they were most likely other load on the machine at L1c time (not proven). Nothing was changed for them.
- The first-walk hitch was real: its worst step at 4x was 105 ms (new label) with a 25 ms shader compile near the camp lead wall. In a quiet run after the fix the worst frame was 34-45 ms and no shader compiled during the walk. The first 4x round above was noisy.
- Steady frame times are unchanged. Draw calls / triangles: identical (walk max 92-95 / 110.8-111.0k, depends on the day's slot).

**Frame cost on this GPU, 4x CPU, median ms, draw + GPU sync** (not an iPad; CPU throttle does not slow the GPU)
| | 1180x820 | 390x844 |
|---|---|---|
| pixel ratio 1 / 1.5 / 2 | 21.2 / 28.1 / 33.0 | 12.7 / 17.2 / 23.8 |
| at 1.5 without the shadow pass | 19.1 | 14.3 |
| at 1.5 straight to screen (no ink / lens pass, no MSAA target) | 19.0 | 11.4 |

- **Shadow "update only when casters move" was not added:** while standing still, casters (marker arrows, characters' idle motion) moved in 60 of 60 frames, so it would never skip. Redrawing shadows every 2nd frame on touch would save about half the pass, but changes the look (shadows lag one frame); owner / lead decision.
- Ink / lens pass: costs about 6-9 ms GPU here at 1.5; left as is (any cut changes the picture). The pixel cap is the saving made.
- Logic step 1.1-1.2 ms at 4x; nothing to do there.

**Checks** (old code = copy of 3922b84, same bodies)
- Built geometry fingerprint (`__perf1.print()`: 75 meshes, 29 walls incl. grip depths and chalk): old = new build = load from cache (`ed164ee3`).
- Picture at 14 instants, 1180x820, mouse screen (`__perf1.shots()`, `FREEZE=1`): 0 pixels differ; calls / tris equal. Touch screens differ by design (pixel ratio).
- `__l1c.fixed()`, `learning()`, `switching()` pass; `sameImage()` unchanged. Route hashes cfb222d6 / f9367117. L1b driver 23/23.
- L1, L1b, L4, W1, P1, G14c, gauge, L1c checks: results identical old vs new (`FREEZE=1`), 0 page errors. Build passes. No new packages.
- Journal with the new button: fits 1180x820 EN and TH (wide map foot now wraps when the button is there); 390x844 TH scrolls 12 px.
- Script changes: `l1cLoad.mjs` cold / warm / CPU; `g7Shot.mjs` THROTTLE, FREEZE, DSF, TOUCH; `edgeProfile.mjs` skips Edge's relaunch (it left a stray browser holding the profile) and turns extensions off (`EDGE_EXTENSIONS=1` to keep them).

**Not verified:** real iPad / Safari (load time, IndexedDB, GPU frame times), touch by hand, a person playing.
