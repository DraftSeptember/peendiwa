// ?debug only (dynamic import from main.js, so the normal game never loads it): check island.json at load,
// M toggles a top-down map of the island over the screen, Esc closes it. Card G-I1, docs/world/ISLAND.md 7.1.
// G-I2 view: V stands you at a scene's spawn with only the island backdrop around you (until G-I3 builds real zone scenes).
// In the view: , and . = previous / next scene · mouse drag or arrows = look around · V or Esc = back to the game.
import * as THREE from 'three';
import data from '../data/island.json';
import { C } from '../config.js';
import { islandModel, checkIsland } from './island.js';
import { islandSvg } from '../ui/islandMap.js';
import { makeBackdrop, hideBoxFor, hiddenAt, ISLAND_FOG } from './islandBackdrop.js';

export function initIslandDebug(game) {
  const errors = checkIsland(data), model = islandModel(data);
  if (errors.length) console.error(`island.json: ${errors.length} problem(s)\n` + errors.join('\n'));
  let el = null;
  const toggle = (on = !el) => {
    if (on && !el) {
      el = document.createElement('div'); el.id = 'islandmap';
      el.style.cssText = 'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:#14201ecc;pointer-events:none';
      el.innerHTML = islandSvg(model, { errors, note: 'no island scenes yet (G-I3) · M / Esc close' });
      el.firstChild.style.cssText = 'width:min(94vw,calc(94vh*1.2));height:auto;max-height:94vh';
      document.body.append(el);
    } else if (!on && el) { el.remove(); el = null; }
    return !!el;
  };

  // ---- G-I2 view
  const ids = [...model.zones.keys()], seaY = C.world.seaLevel, mono = model.monolith;
  let backdrop = null, plate = null, V = null, raf = 0;
  // where you stand in a scene (scene coords) and where you look first: at the Monolith's top, pitch at most 45 deg; on a pitch at the wall; on the summit at the camp
  function stand(id) {
    const z = model.zone(id), c = z.center;
    if (z.pitch) { const p = z.pitch; return { eye: [0, p.base + p.length / 2 + seaY, 14], yaw: 0, pitch: 0 }; }
    const sp = z.spawn.pos, eye = [sp[0] - c[0], z.groundY + seaY + 1.7, sp[1] - c[1]];
    const aim = id === 'summit' ? [...model.zone('camp').center] : mono.center, dx = aim[0] - sp[0], dz = aim[1] - sp[1];
    const yaw = Math.atan2(-dx, -dz), up = id === 'summit' ? -0.15 : Math.min(Math.PI / 4, Math.atan2(mono.topY - z.groundY - 1.7, Math.max(1, Math.hypot(dx, dz) - Math.min(mono.rx, mono.rz))) * 0.6);
    return { eye, yaw, pitch: up };
  }
  function standIn(id) {
    const z = model.zone(id);
    if (plate) { game.scene.remove(plate); plate.geometry.dispose(); }
    const mat = new THREE.MeshBasicMaterial({ color: '#9a9a92', side: THREE.DoubleSide });
    if (z.pitch) { const pf = data.pitchFace; plate = new THREE.Mesh(new THREE.PlaneGeometry(pf.width, z.pitch.length), mat); plate.position.set(0, z.pitch.base + z.pitch.length / 2 + seaY, 0); }
    else { plate = new THREE.Mesh(new THREE.PlaneGeometry(z.size[0] + 20, z.size[1] + 20).rotateX(-Math.PI / 2), mat); plate.position.set(0, z.groundY + seaY - 0.05, 0); }   // the cut-out is the zone + 10 m each side: a G-I3 zone's ground must cover that much too
    plate.name = 'islandPlate'; game.scene.add(plate);
    backdrop.showFor(id, seaY);
    const s = stand(id); V.id = id; V.yaw = s.yaw; V.pitch = s.pitch; game.camera.position.set(...s.eye);
  }
  const keep = o => o.isLight || o === game.sun?.target || typeof o.update === 'function' || (o.isGroup && o.children[0]?.material?.side === THREE.BackSide);
  function view(id = V?.id ?? data.start) {
    if (id === null) return leave();
    if (!model.zone(id)) throw new Error('no scene ' + id);
    if (!V) {
      backdrop ||= makeBackdrop(data);
      V = { hidden: [], fog: game.scene.fog, camUpdate: game.cam.update };
      for (const o of game.scene.children) if (o.visible && !keep(o)) { o.visible = false; V.hidden.push(o); }
      game.scene.fog = new THREE.Fog(C.pal.skyHor, ISLAND_FOG.near, ISLAND_FOG.far);
      game.cam.update = () => {};
      game.scene.add(backdrop);
      const tick = () => {
        if (!V) return;
        const o = game.input.orbit; V.yaw -= o.dx * C.cam.orbitSpeed; V.pitch = Math.max(-1.2, Math.min(1.2, V.pitch - o.dy * C.cam.orbitSpeed)); o.dx = o.dy = 0;
        const k = game.input.keys; V.yaw += ((k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0)) * 0.02; V.pitch += ((k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0)) * 0.015;
        game.camera.rotation.set(V.pitch, V.yaw, 0, 'YXZ'); game.camera.updateMatrixWorld();
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
    standIn(id);
    game.camera.rotation.set(V.pitch, V.yaw, 0, 'YXZ'); game.camera.updateMatrixWorld();
    return id;
  }
  function leave() {
    if (!V) return null;
    cancelAnimationFrame(raf);
    for (const o of V.hidden) o.visible = true;
    game.scene.fog = V.fog; game.cam.update = V.camUpdate;
    game.scene.remove(backdrop); if (plate) { game.scene.remove(plate); plate.geometry.dispose(); plate = null; }
    V = null; return null;
  }
  // what the G-I2 pass asks, from the current view: backdrop draw calls, the Monolith's top on screen, not hidden behind the island, and how tall it stands in pixels
  function measure() {
    if (!V) return null;
    const draw = () => { game.draw(); return { calls: game.stats.calls, tris: game.stats.tris }; };
    backdrop.visible = false; const off = draw(); backdrop.visible = true; const on = draw();
    const z = model.zone(V.id), cam = game.camera.position, off3 = backdrop.position;
    const cx = cam.x - off3.x, cz = cam.z - off3.z, a = Math.atan2(cz - mono.center[1], cx - mono.center[0]);
    const rim = y => new THREE.Vector3(mono.center[0] + Math.cos(a) * mono.rx * 0.9, y, mono.center[1] + Math.sin(a) * mono.rz * 0.9).add(off3);
    const top = rim(mono.topY), base = rim(Math.max(mono.baseY, z.groundY ?? 0));
    const st = game.worldToScreen(top, game.camera), sb = game.worldToScreen(base, game.camera), W = innerWidth, H = innerHeight;
    const inFront = top.clone().sub(cam).dot(new THREE.Vector3(0, 0, -1).applyQuaternion(game.camera.quaternion)) > 0;
    const onScreen = inFront && st.x >= 0 && st.x <= W && st.y >= 0 && st.y <= H;
    const box = hideBoxFor(model, V.id), hit = new THREE.Raycaster(cam.clone(), top.clone().sub(cam).normalize(), 0.5, top.distanceTo(cam) - 25).intersectObject(backdrop, false)
      .find(h => { const p = h.point.clone().sub(off3), part = backdrop.geometry.attributes.mono.getX(h.face.a) > 0.5 ? 'mono' : 'ground'; return !hiddenAt(box, p.toArray(), part); });
    const px = inFront ? Math.round(Math.min(H, Math.max(0, sb.y)) - Math.min(H, Math.max(0, st.y))) : 0;
    return { id: V.id, size: [W, H], backdropCalls: on.calls - off.calls, tris: on.tris - off.tris, monolithTop: onScreen, blocked: hit ? +hit.distance.toFixed(1) : false, monolithPx: px, pitchDeg: +(V.pitch * 57.3).toFixed(1) };
  }

  addEventListener('keydown', e => {
    if (e.target?.closest?.('input,textarea,[contenteditable]')) return;
    if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggle();
    else if (e.code === 'Escape' && el) { toggle(false); e.stopImmediatePropagation(); }
    else if (e.code === 'Escape' && V) { leave(); e.stopImmediatePropagation(); }
    else if (e.code === 'KeyV' && !e.repeat) { if (V) leave(); else view(); }
    else if (V && (e.code === 'Comma' || e.code === 'Period')) view(ids[(ids.indexOf(V.id) + (e.code === 'Comma' ? -1 : 1) + ids.length) % ids.length]);
  }, true);
  game.island = { data, model, errors, toggle, get open() { return !!el; }, view, leave, measure, get viewing() { return V?.id ?? null; }, get backdrop() { return backdrop; } };
}
