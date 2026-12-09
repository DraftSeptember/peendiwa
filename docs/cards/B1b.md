# B1b: belay by watching Nok (level 0, owner 2026-12-09)
Design: docs/DESIGN.md "B1b Belay by watching Nok" (replaces B1's controls; B1 rules otherwise stay). Base `main` (B1 and L1d merged at 412ea20 / bc5caf0). Read the B1 Log in `docs/cards/B1.md`.
Own: `climb/belay.js`, `ui/belayHud.js` (remove or shrink to the one-time hint), `climb/rope.js` (sag drawing), Nok's poses in `climb/climber.js` hooks (`climber.nok`) and `world/npcs.js` stand-in, `climb/climbCam.js` belay camera, `core/input.js` (left button hold / click in belay mode), `src/config.js` `C.belay`, strings, `scripts/b1Checks.js`. Do not touch route placement files.
Pass: as the design. PC only (1180x820, 1920x1080). Screenshots docs/cards/shots-b1b/: Nok reaching for rope before a clip, the fall telegraph, rope tight / good / loop from the same camera, lowering. Log like B1.
## Log

**Built (2026-12-09, dev Sonnet 5.5).** Base: main 74c5afb merged in. The belay is played by watching Nok; the belay HUD is gone.
- `climb/belay.js` (rewritten): auto take-in, pay-out by holding the left mouse button (1.2 m/s, KeyS the same), catch by a left click (Space the same), Esc stops. No key or gauge on screen.
  - Clip: Nok's free hand goes down to her tie-in, takes the rope and pulls it up (`reachT` 0.7 s), then she needs `clipPull` of rope. Too slow = "Slack!" after 1.5 s (as before), pump up, she pulls it herself after 6 s.
  - Fall: a foot slips, the body swings out and the gripping hand shakes for `slipT` 0.7 s, then she comes off. A click while the foot is still slipping, a button already held, or a click after `catchT` 0.4 s = hard; a click in between = soft.
  - Take / lower as in the design: "Take!" = auto take-in until tight; at the anchor she says "Lower me!" (the bubble stays), hold left to lower (1.2 m/s, ramps to 2.4), release stops, over 2 m/s "Easy!"; if nobody touches it, it lowers by itself after 6 s (10 s after you let go).
- `climb/rope.js`: the span from the last draw to the belayer's hand is drawn with the slack it really has. Its belly hangs under a slanting chord and bows OUT from the wall when the chord is near vertical (a plain "down" folded the rope onto itself). Measured on the first three clips: tight 0 px / good 25 to 34 px / loop 123 to 174 px at 1180x820 and 1920x1080 (good 0.99 m, loop 2.9 m deep, down to the ground). `sagDepth` = `C.belay.sag.k` 1.25 x true parabola + `over` for slack beyond the good band.
- `climb/climber.js` (`S.nok.shape`): the reach pose and the slip (loose foot out and down, torso out, hand shake 13 Hz). `world/npcs.js`: the belayer's hands feed or take rope. `climb/lead.js`: Nok's clip starts with the rope already in her hand.
- `climb/climbCam.js`: follows Nok (and the rope down to the belayer), 1.5 m out and 3.2 m to the side so the belly shows in profile; drag with the right (or middle) button, or the left button after 24 px, to look round; it eases back 1.5 s after you let go. No off-screen warning.
- `ui/belayHud.js`: only Nok's bubble (id `nokbubble`, above her highest hand) and the one-line hint (once per save, 4 s). `core/input.js`: left hold / click in belay mode; a left press while the right is held still counts.
- Strings: `belayHint` EN "Watch Nok: hold the left button to give rope or lower, click to catch." TH "ดูนกไว้: กดเมาส์ซ้ายค้างเพื่อปล่อยเชือกหรือหย่อนลง คลิกเพื่อรับตอนตก". Removed the slack-gauge and key-hint strings and Nok's "Not so tight!" line (the belayer can no longer take in by hand).
- `src/config.js` `C.belay`: removed notch/tight/tugAt/stopAt/slow/start; added `target 0.45`, `auto {after 0.9, take 0.6}`, `reachT`, `slipT`, `hintSec`, `sag`, `lower`, `cam`.

**Checks** (`scripts/b1Checks.js`, `__b1.run()`, 1180x820 and 1920x1080; real mouse and key events on the page). The scripted "watching" belayer reads only what a player sees: her joints (a hand down at her tie-in = reaching; a hand going to and fro = the slip; both hands going down after that = she is off), the draws on the rope and her bubble. It never reads the belay's state or timers. Result of the final run, all `pass` items true at both sizes, errors: none:
- HUD while belaying: 0 elements other than her bubble and the hint; hint shows once per save, gone after 4 s. PASS
- Bubble over her body: 0 to 1 of 383 to 555 samples (limit 2 %). PASS. Nok in frame all samples. PASS
- Reach pose seen to the short-rope ("Slack!") when nobody pays out: 2.0 to 2.13 s (>= 0.5). PASS (wall k14 and cave drip-r1)
- Telegraph (slip first seen to the drop): 0.48 s on both lines (>= 0.4). PASS
- Watching belay, her fall on: wall k14 and cave drip-r1 both sent, 0 short-ropes, 1 soft catch, 0 hard. PASS
- Rope reads tight / good / loop: see above. PASS
- Auto take-in keeps the slack in the good band (0.1 to 1.1 m) with no input: 0 of ~4000 frames out of band. PASS
- Lazy belay (nobody touches anything) still ends, 178 s and 187 s. PASS
- Catch: on time soft, Space soft, late/held/pressed during the slip hard; more slack = longer fall. PASS wall and cave
- No ground fall: forced falls from every clip with the most slack, hips >= 1 m above the ground, line then sent. PASS
- Rules (rate 1.2 m/s hold and KeyS, spare rope taken back, short at 2.2 s, self pull at 6.7 s, Easy at 2.0 m/s, release stops, Esc, right-drag orbit and its return, left while right held). PASS
- Learned holds (>= 85 %), no XP/tick/attempt, journal note, lowers on the spot (0.01 and 0.22 m along the face). PASS
- Sweep (all 15 lead lines, the same watching belayer, both sizes): 15/15 sent, 0 short-ropes, 0 hard, tell 0.48 to 0.53 s, no HUD. PASS
- Budgets: hub 45 calls / 67k tris (<= 100 / 120k); cave 42 calls / 92k tris (<= 70 / 110k); at 1920x1080 47 and 43 calls. PASS. JS 314.18 KB gzip (<= 320). PASS

**Calls made.**
- The belayer cannot take rope in by hand any more (design: take-in is automatic); "Not so tight!" is gone with it. The auto belayer both gives and takes back: spare rope returns after 0.9 s at 0.6 m/s, so a big loop lingers on screen for a while.
- The telegraph is 0.7 s of slip (design said about 0.5 s): with 0.55 s the first visible sign (the shake) reached only 0.37 s before the drop. The catch window after the drop is unchanged (0.4 s).
- Left drag orbits only beyond 24 px (the left button is the rope). Esc and S, Space are fallbacks and never shown.
- A button still held when she reaches the anchor does not lower her: press again.
- Fixed on the way: the lead HUD (`stamina.js`) already owns an element `belaysay`, so Nok's bubble is `nokbubble`.

**Not verified / open.** Played by a script only, not by a person: whether 0.4 s to catch is fair with a real hand, and whether the shake and the swing read well enough at the real zoom, need the owner's eye. Nok is small on screen (about 110 px tall on the wall line, 15 to 21 px at the least on the longest line, at the top of a tall route): the camera follows her but keeps the rope down to you in view. The first-clip rope is short, so its belly shows little (2 to 8 px). The cave camera was only checked by the numbers (Nok and the rope in frame), not by screenshots. The existing suites (l1, l1b, l4, l1c, l6, p1, w1, l1d) on this branch: output identical to main 74c5afb, errors: none.
Screenshots `docs/cards/shots-b1b/`: `reach-1180.png` (before a clip, "Clipping!"), `tell-1180.png` (foot slipping, leaning back), `tight-1180.png`, `good-1180.png`, `loop-1180.png` (same camera, same stance), `loop-1920.png`, `lower-1180.png`.
