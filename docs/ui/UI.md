# UI contract v1

Style approved by the owner on 2026-12-01 from `docs/ui/mockup.html` (edit `mockup.src.html`, then run `node docs/ui/build-mockup.mjs`). Where this page and the mockup differ, this page wins. Build card: `docs/cards/G4.md`.

## Idea
A climber's field notebook: warm paper, wobbly ink, chalk marks. One marigold action at a time. No scores, no fail screens, no tutorial pages.

## Tokens
| Use | Value |
|---|---|
| Paper / limestone / ink | #f8f0da / #e9e2cf / #26312f |
| Main action | marigold #f2b441, ink text |
| Stamp, tick, name tab | #a94722 (white text on it is allowed) |
| Dim behind cards | ink at 45% (25% for Sent) |
| Outline | 2.8 px ink, points jittered +-0.9 px, fixed seed per element (no per-frame wobble) |
| Shadow | same path, offset 3,4, ink at 55% (journal 35%) |
| Font | ui-rounded, "SF Pro Rounded", "Segoe UI Variable Display", "Leelawadee UI", Thonburi, "Noto Sans Thai", system-ui, sans-serif |
| Sizes | dialogue 18, action title 20 bold, body 16, smallest readable text 15 (decorative page dots and counter 12-13) |
| Line height | Thai and dialogue 1.5, other 1.35 |
| Touch | pebble 56x56, small button 48 high, call to action 52 high, never below 44x44 |

One `ui/ink.js` draws every outline as an SVG path. No SVG filters, no images, no web fonts.

## Layout
- Edges: 16 px plus `env(safe-area-inset-*)`; viewport meta gets `viewport-fit=cover`.
- Thumb zones (estimate, tune on a real device): bottom corners, iPad 260x300, phone 150x230. Nothing tappable there in walk or climb. Open cards are exempt.
- Walk: pebbles on the right edge from the top, 68 px apart: journal, music. Outfit stays out until it works.
- Climb: walk pebbles hidden. Exit pebble top left, name chip top centre, hint under the chip.

## Screens
- **At boulder**: marigold bubble above the arrow: "Climb" (or "Climb again" after a fall), then name, grade, tries. The "E" key shows only after keyboard input.
- **Dialogue**: name tab, page dots, nodding arrow, last page shows a close mark. First tap completes the typing, next tap advances.
- **Journal**: landscape 900x600 two pages; portrait one page, 16 px from the sides. Rows: tick box, name, date and tries, grade. Selected row shows a large topo, hold legend with six distinct shapes, stamp if sent. Bottom: quest, Music, Language.
- **Climb**: while a hand drags: dashed chalk circle at the shoulder (the true reach), ring on the hand, marigold burst on the hold that would grip now. Nothing else on the wall. No numbers.
- **Stamina rope**: 190 px wide, centred under the climber; clamped above the thumb zones on the phone. Below 22% it thins, frays and shakes (shape first, colour second).
- **Hints**: three, one at a time, first climb ever only: drag, release on a hold, rest on big holds. Each goes away when the player does it. Touch and mouse have different text and pictures.
- **Fall**: "Oof! Soft landing." for 2.4 s, cannot be tapped. Then the label offers another try.
- **Sent**: one card: topo, stamp, tries, "Keep exploring" (marigold), "Open journal".

## Language
English and Thai. First visit: Thai if the browser language starts with `th`, else English. Saved as `lang` in `peendiwa.v1`. Switching is instant and sets `<html lang>`. Problem names stay as they are. All strings live in `src/data/`. The owner corrects the Thai wording.

## Behaviour
- Buttons have real accessible names; cards are dialogs, Esc closes, focus returns to the opener.
- `prefers-reduced-motion`: no shake, nod or pulse; states must still read.
- The saved music setting is applied before the first tap (today, music saved as off needs two taps).

## Not in v1
Title screen, outfits, chalk/skin meters, weather, bundled fonts.

## N8 kit (2026-12-10, lead's decisions for the owner's "upgrade or redesign the UI")
Where this section and the ones above differ, this one wins. Code: `src/ui/theme.js` (tokens as CSS variables, the corners, button states), `src/ui/panels.js` (one panel at a time). Card: `docs/cards/N8.md`.
- **Tokens**: the colours and font above, plus three type sizes on the HUD: heading 20 (pill titles, panel titles), body 16, small 15; corner radius 14; shadow ink 55%; icon line 2.1.
- **Corners** (16 px plus safe area): top left the place card (place name, how many of its climbs are sent, a trail's progress under it; while climbing: the exit pebble and the Monolith's height); top right the pebbles: journal (J), gear (I), map, music; bottom centre one row of context pills, with captions and toasts above it; bottom left the stamina rope while climbing (on a touch screen just above the thumb zone; beside the climber only when the climber is in that corner). A bubble over the world moves out of the corners.
- **Buttons**: hover lifts 2 px, press sinks 2 px, keyboard focus is a 3 px ink ring with a marigold halo. Key caps by the pills and pebbles (E, B, F, G, H, I, J, L) after the first key press, never on touch.
- **Panels**: opening one closes any other (J over the gear panel, I over the journal); Esc closes each; the journal pebble and J open the journal where it was left (the map the first time), the map pebble always the map.
