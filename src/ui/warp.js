// O5: fast travel from the map (owner 2026-12-11, item 11). A tiny hook shared by the island (islandMain.js sets it: what has been reached, whether a warp may
// start now, the warp itself) and the journal's map (ui/map.js, a lazy chunk: it draws a "Go" tag on every place you have reached). Kept apart so the start JS
// does not pull the map in. ZONES: the places you can warp to (the summit is not one: it is the top of the Monolith's pitches).
export const WARP_ZONES = ['camp', 'coast', 'woods', 'crags', 'azure', 'wallbase', 'home'];
export const warp = { can: () => false, seen: () => false, go: () => false, here: () => null };   // (O6: here, the place you are in: no Go to it)
