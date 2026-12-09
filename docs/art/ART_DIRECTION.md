# Art direction: the goal picture (owner 2026-12-09)

Goal: `docs/art/GOAL_camp.webp` (owner's own picture, "This is our goal"). It is the same camp we have (orange tent left, yellow tent right, logs and fire in the middle, crash pad front left, three boulders, a ring of limestone cliffs behind), painted: warm sun, soft painterly shading, no black ink lines.

Owner choices 2026-12-09:
- Keep the curved horizon (our wide lens, `render/lens.js`). Everything else follows the goal picture.
- No black outlines (the goal has none). This replaces "see the outline around rocks and characters" in lock L1; the rest of L1 stays (curved horizon, no black corners, nothing copied from ArtRef.mp4).
- Characters change too: real proportions like the goal (hero: black tee, purple climbing pants, red chalk bag, dark messy hair).
- No painted symbols on the boulders (the goal has them; we keep G11: shape + chalk only).
- Start with light, colour, sky and clouds now; cliffs, ground, trees and props after L1d merges (L1d owns the cliff faces).

## What differs today (lead, side by side at 1920x1080, camp start view)

| Part | Goal | Today | Card |
|---|---|---|---|
| Light and colour | warm golden sun from the upper left, cool soft shade, saturated but gentle colours, light falling in shafts between cliffs | flat pale light, rock almost white, low contrast | A1 |
| Shading | soft painterly gradients, a few soft bands | hard 3-band toon | A1 |
| Lines | none; shapes read by light vs shade and colour | thick black ink everywhere | A1 |
| Sky and clouds | deep blue overhead fading paler at the horizon; big cumulus with shaded undersides | light teal sky, flat small puffs | A1 |
| Distance | far cliffs lighter and bluer (air haze) | same strength near and far | A1 |
| Cliffs | golden ochre limestone, vertical grey/orange streaks, horizontal ledges and cracks, green tops, hanging vines, grass on ledges | cream columns with few details | A2 (after L1d) |
| Ground | grass with tufts and colour variation, wildflowers (white, yellow, pink), clover, worn dirt paths with pebbles | flat green, one dirt disc | A3 |
| Trees | broadleaf, clumped round canopies with lit edges, branches | low-poly lollipops | A4 |
| Camp props | cloth tents with sag, door flap, guy ropes, pegs; quilted pad; logs with bark and end rings; fire with a stone ring | pyramids, flat boxes | A5 |
| Characters | real proportions, simple clothes | chunky toon, big head | A6 |

Limits for every A card: L3 (hub <= 80 draw calls, <= 120k triangles incl. shadows; JS <= 320 KB gzip), PC first (checks at 1180x820 and 1920x1080), keep the lens, 0 console errors. Nothing copied from ArtRef.mp4 or any existing game.
