# G6c: map page and journal by sector
Level: 1. Design: docs/DESIGN.md "Locations and map", UI rules docs/ui/UI.md. Branch `g6c-map`. Starts after G6b is merged (needs layout data and sector switching).

Own: `src/ui/journal.js` and a new `src/ui/map.js`, strings EN/TH. Do not touch world, climb, lens.

## Pass criteria
1. Journal opens on a "Map" page: coastline, wobbly karst ring, hub + 3 sector blobs, dashed trails, one pebble per problem (filled when ticked), marigold hat on the sector you are in. Drawn from layout data, not a fixed image (changing the seed changes the drawing).
2. Tap a sector: flips to its problem list with names, grades, topo SVG, attempts, tick date, same style as today. Back returns to the map.
3. Thai mode: all sector and problem names render in Thai, nothing clipped at 1180x820 and 390x844.
4. Touch targets >= 44 px; works with mouse and touch.
5. JS +5 KB gzip at most, no new draw calls in walk mode, no console errors, build passes.
6. G4 journal criteria still true.

## Log

2026-12-03, branch `claude/g6c-map-30ef6f`. Measured on the dev server with `?debug` in headless Edge (d3d11) at 1180x820 (mouse input) and 390x844 (mobile emulation, touch input), EN and TH. Screenshots (full page): `docs/cards/shots-g6c/{ipad|phone}-{en|th}-{map|garden}.jpg`, `seed-test-ipad-en-map.jpg`.

- 1 PASS: map is inline SVG built in `ui/map.js` (0 images): coastline (hub shore formula of terrain.js, sea edges taken from the shell and drip outlines), hub karst ring (same pillar sequence as karst.js, 3 gate gaps), each sector's own arc, hub + 3 sector blobs, 26 dashed trails, 20 pebbles (3 hub + 17 generated; filled and checked = ticked), marigold hat on the current sector's name tag (checked in hub, garden, shell, drip). No pebble under a name tag at either size. Seed test (`C.world.seed` changed to 'peendiwa-seedtest', then reverted): 17/17 sector pebbles moved, garden 6 -> 5 and drip 5 -> 6 problems, 112 of 193 SVG paths differ; hub pebbles unchanged (hand-made); after the revert the drawing is identical to before.
- 2 PASS: all 4 places open from the blob and from the name tag; rows show tick box, name, date, tries, grade; topo + hold legend + stamp as before; row tap selects; Back returns to the map with focus on that place. Quest, Music and Language are now on the map page only.
- 3 FAIL for one sub-point: sector names and all 17 generated problem names render in Thai; 0 clipped text, 0 text under 15 px, 0 name tags overlapping or leaving the map, lists need no scroll at either size. The 3 hand-made hub names (Morning Papaya, Tufa Noodle, Long Tail) stay English: they have no Thai name and UI.md says "Problem names stay as they are". Adding them would also change the walk label and Sent card, so it needs a lead/owner decision.
- 4 PASS: smallest button 48 px high (Back, Music, Language). Place targets: 1180x820 hub 148x140, sectors >= 103x109; 390x844 hub 81x77, sectors >= 58x61 (name tags are part of the target). Rows >= 60 high, close 56x56. Mouse at 1180x820, touch at 390x844, Enter on the keyboard.
- 5 PASS: JS 239.38 -> 242.84 KB gzip (+3.46; 7.16 KB left under L3). html 2.42 unchanged. Walk mode draw calls and triangles identical between a build of f6b7165 and this build at 8 camera yaws in hub (37-64 calls) and garden (23-35), also after opening and closing the journal. No console errors or warnings except the old `/favicon.ico` 404. Build passes. No new packages.
- 6 PASS for what was re-run: journal pebble, J, Esc (map and list), X, outside tap close; focus returns to the opener; Tab stays inside; walking 0.000 m while open, 2.8 m after; walk pebbles hidden; Music off/on (gain 0 / 0.5, saved); Language switches live and is saved; resize keeps the page; real `easy` climb shows the Sent card, "Open journal" lands on the map, the sent problem is preselected in its list, "Keep exploring" closes; corrupt save still draws 20 empty pebbles, hat in the hub. NOT re-run: the full G4 32-screen sweep.
- Not checked: real iPad/phone, screen reader, Safari (the wide map uses container query units), Thai wording of the 6 new strings (owner).
- Note: the first journal open in a session computes the 3 sector layouts: 88-101 ms on this machine, 6 ms afterwards.
- Map is schematic: sectors are scaled 0.9 and turned so their gate faces the hub; the portrait view box has extra sea and sky and hangs the garden/shell tags below their blobs. Map CSS lives in `ui/map.js` (index.html untouched). Save is only read.
