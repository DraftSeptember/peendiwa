# B1b: belay by watching Nok (level 0, owner 2026-12-09)
Design: docs/DESIGN.md "B1b Belay by watching Nok" (replaces B1's controls; B1 rules otherwise stay). Base `main` (B1 and L1d merged at 412ea20 / bc5caf0). Read the B1 Log in `docs/cards/B1.md`.
Own: `climb/belay.js`, `ui/belayHud.js` (remove or shrink to the one-time hint), `climb/rope.js` (sag drawing), Nok's poses in `climb/climber.js` hooks (`climber.nok`) and `world/npcs.js` stand-in, `climb/climbCam.js` belay camera, `core/input.js` (left button hold / click in belay mode), `src/config.js` `C.belay`, strings, `scripts/b1Checks.js`. Do not touch route placement files.
Pass: as the design. PC only (1180x820, 1920x1080). Screenshots docs/cards/shots-b1b/: Nok reaching for rope before a clip, the fall telegraph, rope tight / good / loop from the same camera, lowering. Log like B1.
## Log
