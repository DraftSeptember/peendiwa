# G1b: art fixes before G1 is accepted (level 1; blocks MVP 1)
Lead's verdict on G1 from own screenshots at 1180x820: function accepted, look not yet. Read docs/cards/G1.md Log for layout.

Seen and to be fixed
1. Not cel: rocks, ground and foliage show smooth gradients (smooth normals, hemisphere-style light, blended vertex colours, soft fuzzy shadow edges). Want flat bands: 2-3 tones with hard edges, hard-edged shadow, path/sand/grass meeting at crisp edges. Also drop the brown cast: limestone must read cream #e9e2cf / grey #a9aca0, sky clearly teal #57bdb5 (now pale grey-green).
2. Hero: pointed beak-like chin, head too small, chalk bag is on the belly side (must be on the back, visible from the normal camera), trousers hide or sink the feet in back view, feet fade into the ground at spawn. Hero must spawn with back to the camera. Aim: friendly rounded head about 1/5 of height, slim tapered limbs, loose trousers, visible bare feet on the ground.
3. Ink is too thin and patchy: add inner creases from depth-reconstructed normals (missing now, only depth Laplacian), about 2 CSS px, also around hero, boulders, tents; still none on flat ground.
4. Horizon sagitta is about 1.3% of screen height in the sea view: want 3-5%, straight trunks near the edge visibly bow, hero not stretched.
5. From camp, sky has no clouds and the boulders hide behind trees: show at least 2 cloud groups, clear sightlines from camp to all 3 boulders, no tree crown covering more than 25% of the screen on the trails.
Do not change boulder mesh shapes (G2 owns them). Keep all G1 criteria (budgets, lens round-trip) true.

## Log
- dev2 pass (1180x820 built-in browser; 390x844 screenshots unusable, pane is landscape and crops the canvas, so portrait checked numerically: hero 34% of height before distPortrait 2.7->3.1, expect ~30%).
  1. FIXED (mostly): ambient + one sun (no hemisphere), 3 hard tones, BasicShadowMap (hard edge, slightly jagged on tree crowns), fragment palette snap in toon.js (vc colours snap to nearest palette entry; rock meshes use a 5-colour rock palette): path/sand/grass/limestone meet at crisp edges. Cream/grey limestone, sky teal. Still: snapped edges follow terrain triangles (slightly polygonal); dark slope shade tone in camp foreground is heavy.
  2. FIXED: forward vector was inverted (eyes and toes pointed backwards), now correct. Round head (~1/5.5 of height), bucket hat, loose trousers end mid-calf, bare shins and feet visible, chalk bag + rope belt on the back, back to camera at spawn. Still: arms read as thin sticks, ink creases make skin segments look jointed (puppet-like), face is two dots.
  3. FIXED: depth-reconstructed quadrant normals give inner creases (~2 CSS px: inkW = 1.0*dpr per side, crease threshold 0.1). Visible on walls, trees, tents, hero. Boulder faces stay clean (smooth meshes; G2).
  4. FIXED: lens k 0.4 -> 1.0, camera fov 97 -> 117 (centre scale unchanged, hero not stretched). Horizon sagitta about 3.5% of screen height (about 20 px of 556 in sea view, read by eye); trunks near edges bow.
  5. FIXED: 14 cloud groups at 16-42 deg elevation (6+ visible from camp); trees cleared 5.5 m from trails and 5 m from camp->boulder lines: all 3 boulders visible from camp; no crown above 25% on trails seen (marker close-up).
  Numbers: 19-25 draw calls, 84.8-86.9k tris, build JS 203.8 KB gzip, round-trip error 7.6e-10 px, no console errors.
