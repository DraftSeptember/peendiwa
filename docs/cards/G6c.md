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
