# B1b: belay by watching Nok (level 0, owner 2026-12-09)
Design: docs/DESIGN.md "B1b Belay by watching Nok" (replaces B1's controls; B1 rules otherwise stay). Base `main` (B1 and L1d merged at 412ea20 / bc5caf0). Read the B1 Log in `docs/cards/B1.md`.
Own: `climb/belay.js`, `ui/belayHud.js` (remove or shrink to the one-time hint), `climb/rope.js` (sag drawing), Nok's poses in `climb/climber.js` hooks (`climber.nok`) and `world/npcs.js` stand-in, `climb/climbCam.js` belay camera, `core/input.js` (left button hold / click in belay mode), `src/config.js` `C.belay`, strings, `scripts/b1Checks.js`. Do not touch route placement files.
Pass: as the design. PC only (1180x820, 1920x1080). Screenshots docs/cards/shots-b1b/: Nok reaching for rope before a clip, the fall telegraph, rope tight / good / loop from the same camera, lowering. Log like B1.
## Log

**WIP 2026-12-09, not finished (usage limit hit).** Built: B1b controls, rope sag, Nok's reach and slip poses, bubble only, belay camera, new `scripts/b1Checks.js`. Build was 313.96 KB gzip before the last small fixes (not rebuilt).
Checked at 1180x820 only, `__b1.watch` only:
- Wall (k14): sent, 0 short-ropes, soft catch, telegraph 0.48 s, belly in band, 45 calls / 64k tris, no errors.
- Cave (drip-r1): sent, 0 short-ropes, but a HARD catch: the script did not see the cave fall (both hands and hips going down faster than 0.8 m/s). Either the cue in `eyes()` or the game's cave fall needs a look. Belly out of band 245 of 4580 frames (max 3.64 m), likely from the same missed cue; not confirmed.
- Her bubble covers her body in some samples (wall 2 of 383, cave 25 of 400): needs a higher or offset placement.
Left: fix the above; run `__b1.run()` and `__b1.sweep()` at 1180x820 and 1920x1080; screenshots into `shots-b1b/`; look at camera, sag and poses by eye; rerun the other suites against main; rebuild; write the real Log.
