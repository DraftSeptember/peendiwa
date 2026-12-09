# B1d: quick-time prompts by Nok (level 0, owner 2026-12-09)
Design: docs/DESIGN.md "B1d Quick-time prompts by Nok" (on top of B1c; also the tired-Nok pill). Base: your branch `claude/b1-belayer-c2cfc1` at 5cd2191 (B1c, not merged); merge main in first.
Own: same files as B1c plus the journal settings row. Don't touch route placement.
Pass: as the design, PC only (1180x820, 1920x1080). Screenshots docs/cards/shots-b1d/: the S cap at a clip, the Space cap on the telegraph, the closing ring and a "Perfect!", the tired pill, the settings row (TH and EN). Log like B1c.
## Log
**Built (2026-12-09, dev Sonnet 5.5).** Base: main 05e8930 merged into B1c (5cd2191). With the prompts setting on (default), Nok shows small inked key caps and a ring while you belay; off = B1c exactly.
- `ui/belayHud.js`: two elements, `#belaycap` (an inked cap, "S" or "Space") and `#belayring` (a plain rounded outline). Both are placed from her screen box (her 13 joints through the lens, plus 9 px). The cap sits to the right of the box at hip height (left when there is no room), 14 px away, and moves under her bubble's box if they would meet. The ring is the box plus a margin that goes from 94 px to 4 px in 0.6 s. Both sit under her bubble in the page order and take no clicks.
- `climb/belay.js` (`cue()`): the three moments only.
  - S cap while the reach / wait for a clip lasts, fills while S is held (the 1 m of rope it takes), gone when she goes for the clip.
  - Space cap from the start of the telegraph to the moment the catch is decided; golden while Space is held.
  - Ring: its meeting with her is timed when the telegraph starts, from where she is and the rope as it is (`lead.tightIn()`). On a wall: the rope comes tight after a free fall of her drop; the ring meets her 0.15 s before that, so the 0.3 s window ends when the rope has her (the same moment B1c decided). Under a roof she hangs at the rope's length already, so the ring meets her 0.15 s after she lets go and the window is 0.15 either side, ending where B1c's check did (0.3 s after). Measured: the wall is predicted to within 0.02 s.
  - Shift: the first tap after the ring shows counts. In the window (meeting +- 0.15 s) with Space held = soft catch and "Perfect!" in her bubble (it stays over "Nice catch"). A tap before the ring shows = a hop for nothing (normal catch). Early or late = normal catch. No prompt for taking in, "Take!" or lowering.
- Setting: journal map page, a row "Belay prompts: on / off" (TH: ปุ่มช่วยบีเลย์: เปิด / ปิด), default on, saved as `belayPrompts`. A Great belay with prompts off saves `star` and the journal note shows a star before the rating.
- Resting pill (`ui/bubble.js`): after a Scary belay the "Belay Nok" pill reads "Nok is resting" (TH: นกขอพัก), is greyed (opacity .55, no colour), and pressing B or clicking does nothing, until the slot moves on. It is read when the pill shows and every half second.
- `lead.js`: `tightIn()`. `core/save.js`: `getPrompts / setPrompts`, `star`. New lines: `perfect` ("Perfect!" / เป๊ะเลย!).

**Checks** (`scripts/b1Checks.js`; the watching belayer now taps Shift when the ring's edge is within 17 px of her, read from the page). All 32 items pass at 1180x820 and 1920x1080, 0 errors:
- Prompts only at the three moments: 0 frames with a cap or ring outside them (wall and cave, and with no input at all); one S cap per clip (7 and 8), one Space cap and one ring per fall.
- Place: the cap never over her, at most 23 px from her box, never off screen, never over her bubble; the ring never crosses her and is at most 102 px from her at its widest (limit 120). The same on all 15 lead lines (sweep) at both sizes: 15 of 15 sent, 15 Great, 15 Perfect, 0 caps or rings over her; smallest Nok 15 px (1180) / 21 px (1920).
- Perfect: the scripted tap at the meeting gives Perfect and a soft catch on the wall and in the cave; no hop, early (0.3 s before), late (0.3 s after), a hop in the tell, or no brake = not soft, no Perfect. More slack is a longer fall as before.
- Off: no cap or ring in any frame; Great, 1 soft catch; the B1c timing rules and drops are the same as before to the centimetre (wall right 1.2 m / none 0.8 m / no brake 2.3 m; cave 1.34 / 0.63 / 2.16).
- Star: Great with prompts off has it (saved, and in the note text); with prompts on it has not; a Scary one has none.
- Setting row: reads "Belay prompts: on", off after a click, on after another, saved each time.
- Resting pill: "Belay Nok" before; "Nok is resting", greyed, B refused after a Scary belay; "Belay Nok" again and B works when the slot moves on.
- B1c items unchanged (all still pass): good belayer Great on wall and cave, no input ends safely, short-rope / no brake / hop / slack / near deck / take / lower / rating / learn share, never a ground fall, budgets.
- Existing suites l1, l1b, l4, l1c, l6, p1, w1, l1d: output byte-identical to main. JS 316.83 KB gzip (<= 320). Draw calls and triangles as before (wall 45 / 67k, cave 43 / 94k).

**Screenshots** `docs/cards/shots-b1d/` (1180x820): `cap.png` / `cap-th.png` (S at a clip), `space.png` (Space on the telegraph), `ring.png` (the ring closing), `perfect.png` / `perfect-th.png`, `pill.png` / `pill-th.png` (resting pill), `setting.png` / `setting-th.png` (settings row).

**Calls I made:** (1) the ring meets her 0.15 s before the rope is tight on a wall (so the tap window ends when B1c's decision was made, and the soft catch is still applied at the tight moment, not late). (2) Under a roof the ring meets her 0.15 s after she lets go. (3) The ring is a rounded box round her joints, not a circle: a circle round a tall box would go over 120 px away at the sides. (4) "Perfect!" has no effect on the rating. (5) The star lives in the saved note of that belay, so a later belay of the same line replaces it.

**Not verified:** how it feels to hit the ring by hand (the 0.3 s window, the ring only lasts 0.6 s and Nok is falling fast); the Thai wording by a native reader; the cap on a very small Nok on a screen narrower than 1180 px; the pill when the slot changes while you stand at it (it is read every half second, tested by a change then a wait of a second).
