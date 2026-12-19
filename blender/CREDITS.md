# island_world.blend: asset credits

- **Kenney Nature Kit** (kenney.nl/assets/nature-kit), CC0 1.0 public domain. Used for: trees, palms, pines, bushes, tents, campfire, logs, log stack, sign, canoes, and the mossy boulders (re-skinned with `M_Rock`). The source models are in the hidden `_AssetLibrary` collection. Their leaf, wood and stone materials were retinted to warm greens.
- Also from the Kenney Nature Kit (2026-12-11): ferns and leafy ground cover (`plant_flat*`, `grass_leafs*`), flowers, stumps and logs, instanced by Geometry Nodes in the Mossy Woods (only in Blender).
- Everything else (terrain, ocean, Monolith spires, cliff columns, sea stacks, sea caves, pier, ranger cabin, gear hut, gazebo, fishing boat, crag decks and ropes, portaledges, chalk lines, clouds, mist) was built procedurally by script in this file. The script helpers are in the text block `island_lib.py`.

The layout follows the owner's island concept: Sunlit Coast (SW), Basecamp Hub and cove pier (S), Canopy Crags (W, tiered), Mossy Woods and cabin (centre-south), Azure Cliffs (E), and the Monolith (N, peak 182 m). The footprint is about 500 × 500 m.

## A4 (2026-12-19): free surface textures used by the game (public/island/tex_*.webp)

All from **Poly Haven** (polyhaven.com), CC0 1.0 public domain, downloaded as the 1k diffuse and normal (GL) maps. The game does not use them as photos: each is reduced to a 512 px
HIGH-PASSED grey detail (blurred copy subtracted, range stretched) and packed three to a file, so the toon colours stay the game's own and the photo only adds grain.
The script is `scripts/a4PackTextures.py` (inputs in a scratch folder, not in the repo).

| File | Channels | Source asset (Poly Haven) | Link | License |
|---|---|---|---|---|
| `tex_rock.webp` | R grey detail, G and B normal x y | Rock Boulder Dry (`rock_boulder_dry`), Rob Tuytel / Poly Haven | https://polyhaven.com/a/rock_boulder_dry | CC0 |
| `tex_cliff.webp` | R grey detail, G and B normal x y | Cliff Side (`cliff_side`) | https://polyhaven.com/a/cliff_side | CC0 |
| `tex_ground.webp` | R sand, G grass and forest floor, B trail and stones | Coast Sand 01 (`coast_sand_01`), Forrest Ground 01 (`forrest_ground_01`), Rocky Trail (`rocky_trail`) | https://polyhaven.com/a/coast_sand_01 · https://polyhaven.com/a/forrest_ground_01 · https://polyhaven.com/a/rocky_trail | CC0 |
| `tex_cloth.webp` | R wood planks, G linen weave, B denim weave | Weathered Planks (`weathered_planks`), Rough Linen (`rough_linen`), Denim Fabric (`denim_fabric`) | https://polyhaven.com/a/weathered_planks · https://polyhaven.com/a/rough_linen · https://polyhaven.com/a/denim_fabric | CC0 |

Poly Haven asks for no credit under CC0; it is listed anyway. The .blend itself is not shipped in the game and was not changed for these.

A4 second pass (2026-12-19): `blender/a4_props_edit.py` adds a few hand-made parts to the Kenney camp tents and canoe (tent pegs and a rug, canoe seats and a paddle; our own geometry, no new asset). The edited copy is `blender/island_world_a4.blend`; only `public/island/props.bin` was re-exported from it.
