// O1 seam shot body for g7Shot.mjs: env-free, reads window.__o1 = { zone, x, z, tx, tz } set by the caller's prefix
document.getElementById('ui') && (document.getElementById('ui').style.display = 'none');
const P = window.__o1; g.goto(P.zone); const yaw = Math.atan2(P.tx - P.x, P.tz - P.z);
g.teleport(P.x, P.z, yaw); g.cam.st.yaw = yaw; g.cam.st.pitch = 0.05; g.step(3); g.draw();
for (const Z of g.zones.values()) if (g.live.has(Z)) while (!Z.ground.ready?.()) Z.ground.prep?.(50);
await new Promise(r => setTimeout(r, 500)); g.step(2); g.draw();
return { here: g.here, calls: g.stats.calls, tris: g.stats.tris };
