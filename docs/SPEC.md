# Project: Cozy outdoor bouldering game (web app)

Owner's spec, 2026-12-01. Do not edit.

## Vision
A calm, stylized 3D third-person game about outdoor bouldering. Wander a small crag valley, chat with NPC climbers, and climb boulder problems. Mood: chill, cozy, exploratory, not hardcore.

## Visual style
- Flat toon/cel shading with dark outlines (outline post-process pass)
- Limited palette: teal sky, cream/grey limestone, green foliage, warm accents
- Very wide FOV third-person camera (~95–100°) plus a subtle barrel/fisheye distortion shader so the world feels curved and cozy
- Low-poly geometry; rocks generated procedurally (noise-displaced meshes) for now
- Minimal UI: small icon buttons on the right edge (music, outfit, topo journal)
- Speech bubbles above NPC heads (hand-drawn style text boxes)

## Setting
Thai limestone crag inspired by Railay: tufas, overhangs, jungle trail, sea view, a small campsite. (Swappable later.)

## Tech
- Three.js + Vite, JavaScript (or TypeScript)
- Must run well on iPad and mobile browsers (touch first) and also on desktop (mouse/keyboard)
- Target 60fps on iPad; keep draw calls and polycount low

## Two modes
### 1. Walk mode
- Third-person movement: virtual joystick on touch, WASD on desktop
- Explore the valley; walk up to a boulder problem's start marker to enter climb mode
- NPC climbers give "beta" hints and small quests through speech bubbles

### 2. Climb mode (core mechanic: hand-by-hand grip)
- Camera swings to face the wall
- Each thumb controls one hand: press and drag on the left half of the screen to move the left hand toward a hold; lift to release. Same for the right hand on the right half. (Desktop: left/right mouse buttons plus mouse movement.)
- A hand grips if released onto a hold within its reach radius
- Feet are auto-placed by the game; simple 2-bone arm IK for the hands
- Stamina bar: drains while hanging (faster on bad holds and steep angles), recovers on jugs/rest holds
- Out of stamina → let go → switch the character to ragdoll ONLY for the fall (funny tumble onto the crash pad)
- Reaching the top-out hold = problem complete → ticked in the topo journal

## Outdoor mechanics (phase 2)
- Friction affected by time of day and humidity (cool morning = better grip)
- Chalk meter (tap to chalk up, restores grip)
- Skin meter (drains across attempts; rest at camp)
- Crash pad placement before attempting a problem
- Rain closes the crag

## Hold types
jug (easy rest), crimp (high drain), sloper (friction-sensitive), pinch, pocket, tufa

## MVP scope (build this first)
1. One small valley scene with the toon look, outlines, and wide-FOV camera
2. Walk mode with joystick/WASD controls
3. 3 boulder problems (easy / medium / hard) with placed holds
4. Climb mode with hand-by-hand grip, stamina, IK arms, ragdoll fall
5. 2 NPCs with speech-bubble dialogue
6. Topo journal listing problems and tick status (save to localStorage)

## Later
- Optional "precision foot" mode (drag a foot onto a hold)
- Route setter: tag holds on any boulder to create and share problems
- Outfits / collectibles
- Day/night cycle and weather

## Start by
Setting up the Vite + Three.js project, the toon shader, the outline pass, the wide-FOV camera, and a test boulder. Then build walk mode, then climb mode.
