// G13c checks (browser, ?debug; loaded after climbDriver, climbChecks, g13Checks). await __g13c.radius() | .noFeel() | .stages() | .ease() | .chalk() | .decoys() | .help() | .beta() | .corrupt() | .attempts('hub', 5)
(() => {
  const G = () => window.__game, C = () => G().climb, step = n => G().step(n, 1 / 60), r3 = v => (v == null ? v : +v.toFixed(3)), q = () => window.__g13, KEY = 'peendiwa.v1';
  const V = () => new (G().THREE.Vector3)();
  const leave = () => { if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); } };
  const enter = async id => { leave(); const g = G(); g.journal.hideSent(); g.journal.hide(); const b = g.active.find(x => x.id === id); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(30); g.modes.enterClimb(id); for (let i = 0; i < 240 && C().phase !== 'climb'; i++) step(1); };
  const counts = (id, n) => q().dial(id, n);
  const found = () => document.querySelectorAll('svg.ov circle[fill="#fffdf2"]').length;
  // release a dragged hand `d` m from the grip point of hold 2 after `hover` frames
  async function release(n, d, hover = 40) {
    q().fresh(); await enter('easy'); leave(); if (n) counts('easy', n); await enter('easy'); q().off('L'); const a = q().aimAt('L', 2, d); a.hover(hover); const felt = a.h.felt, p = C().pump, y = a.h.pos.y, s = C().slides, got = a.up(); step(1);
    const dust = found(); step(10); const slid = y - a.h.pos.y; return { d, hoverFrames: hover, tier: C().tierOf(2), felt, got, state: a.h.state, slidCmAfter10f: r3(slid * 100), slides: C().slides - s, dustCircles: dust, pumpAdd: r3(C().pump - p) };
  }
  async function radius() {
    const out = [];
    for (const [n, R] of [[0, 0.18], [1, 0.22], [2, 0.28], [3, 0.34]]) { const i = await release(n, R - 0.01), o = await release(n, R + 0.01); out.push({ stage: n, R, inside: i.got, outside: o.got, ok: i.got === 2 && o.got === -1 && i.tier === n }); }
    out.push({ card: '0.17 grips / 0.19 slides', at017: await release(0, 0.17), at019: await release(0, 0.19) });
    return out;
  }
  async function noFeel() { const out = []; for (const n of [0, 3]) out.push(await release(n, 0.05, 6)); return out; }
  // the slide itself, watched frame by frame from a still hand on bare rock
  async function slide() {
    q().fresh(); await enter('easy'); q().off('L'); const a = q().aimAt('L', 2, 0.25); a.hover(30); const p0 = a.h.pos.clone(); a.up(); const path = []; for (let f = 1; f <= 30; f++) { step(1); if (f % 4 === 0) path.push(r3((p0.y - a.h.pos.y) * 100)); } return { downCmEvery4f: path, state: a.h.state };
  }
  async function stages() {
    const out = [];
    for (const [lab, n, tick] of [['never', 0], ['1 count', 1], ['2 counts', 2], ['3 counts', 3], ['4 counts', 4], ['tick', 0, true]]) {
      q().fresh(tick ? { tickMarks: { mid: [{ h: 4 }] } } : {}); await enter('mid'); leave(); if (n) counts('mid', n); await enter('mid'); const w = C().walls.mid; w.learn(true); const h = w.holds[4];
      step(60); C().S.pump = 20; const p = C().pump; step(120); const rate = (C().pump - p) / 2;
      out.push({ lab, stage: C().tiers[4], rv: h.rv, chalk: r3(h.ca), rockSmear: r3(w.smears.sA.value[4].w), oldHold: h.old, radius: [0.18, 0.22, 0.28, 0.34][C().tiers[4]], pumpPerSec: tick ? '-' : r3(rate), inReachLifted: Math.max(...w.holds.map(x => x.br)) > 0.5 });
    }
    return out;
  }
  async function ease() {
    const out = [];
    for (const [from, to, i] of [[0, 1, 'old'], [0, 1, 'new'], [1, 2], [2, 3], [0, 3]]) {
      q().fresh(); if (from) counts('mid', from); const w = C().walls.mid; w.learn(true); counts('mid', to); const h = i ? w.holds.find(x => x.old === (i === 'old')) : w.holds[4], a = [h.rv, h.ca];
      leave(); const g = G(), b = g.boulders.find(x => x.id === 'mid'); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(30); g.modes.enterClimb('mid'); let n = 0; while (C().phase !== 'climb' && n++ < 300) step(1);
      const atClimb = [h.rv, h.ca]; let f = 0, mid = null; while (h.ease && f < 200) { step(1); f++; if (f === 36) mid = [r3(h.rv), r3(h.ca)]; }
      out.push({ counts: from + ' -> ' + to + (i ? ' (' + i + ' chalk hold)' : ''), before: a, atClimbStart: atClimb, at0_6s: mid, end: [h.rv, h.ca], seconds: r3(f / 60) }); leave();
    }
    return out;
  }
  // others' chalk per route against the table, on every wall of every place (fresh save). sig = which holds and where the decoys are, to compare across loads
  async function chalk() {
    q().fresh(); const W = await import('/src/climb/wall.js'), L = await import('/src/world/gen/layout.js'), g = G(), rows = [];
    for (const place of ['hub', 'garden', 'shell', 'drip']) {
      leave(); if (g.place.id !== place) { g.goTo(place); step(30); }
      for (const b of g.active) {
        const w = C().walls[b.id]; w.learn(true); const v = Number(b.grade.slice(1)), [share, dec] = v <= 2 ? [0.7, 1] : v <= 5 ? [0.4, 2] : v <= 8 ? [0.15, 2] : [0, 0];
        const old = w.holds.filter(h => h.old).map(h => h.i), lit = w.smears.sA.value.slice(0, w.smears.sN.value).filter(s => s.w > 0), clear = Math.min(9, ...w.decoys.flatMap(d => w.holds.map(h => Math.hypot(h.u - d.u, h.y - d.y))));
        rows.push({ id: b.id, grade: b.grade, holds: w.holds.length, old: old.length, want: Math.round(share * w.holds.length), decoys: w.decoys.length, wantDecoys: dec, litSmears: lit.length, strength: [...new Set(lit.map(s => r3(s.w)))].join(), decoyClearM: r3(clear), shapesDrawn: w.holds.filter(h => h.rv > 0).length,
          sig: old.join('.') + '|' + w.decoys.map(d => d.u.toFixed(3) + ',' + d.y.toFixed(3)).join(';'), ok: old.length === Math.round(share * w.holds.length) && w.decoys.length === dec && lit.length === old.length + dec });
      }
    }
    g.goTo('hub'); step(10);
    const table = Object.fromEntries(['V0', 'V2', 'V3', 'V5', 'V6', 'V8', 'V9', 'V10'].map(gr => { const o = W.oldChalk('x', gr, 20); return [gr, [o.holds.size, o.decoys]]; }));
    return { routes: rows.length, allOk: rows.every(r => r.ok), table20holds: table, rows };
  }
  const sig = () => ['easy', 'mid', 'hard'].map(id => { const w = C().walls[id]; return w.holds.filter(h => h.old).map(h => h.i).join('.') + '|' + w.decoys.map(d => d.u.toFixed(3) + ',' + d.y.toFixed(3)).join(';'); });
  // a hand dragged onto a face point P: hover, release. -> {inReach, cand, felt, got, near (m to the topo line)}
  let pid = 3000;
  function at(k, P, hover = 40) {
    const c = C(), h = c.hands[k], id = ++pid, send = (type, x, y) => document.getElementById('c').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    const x = innerWidth * (k === 'L' ? 0.25 : 0.75); send('pointerdown', x, 400); for (let f = 0; f < hover; f++) { h.aim.copy(P); step(1); } h.aim.copy(P); const cand = h.cand?.hold.i ?? null, felt = h.felt; send('pointerup', x, 400); step(1);
    return { inReach: P.distanceTo(c.shoulder(k)) <= c.reach, cand, felt, got: h.state === 'snap' || h.state === 'grip' ? h.hold.i : -1 };
  }
  async function line() { return import('/src/climb/topo.js'); }
  // a point on the rock in reach of hand k, away from every hold (game metric), with the distance to the topo line in [lo, hi]
  async function bare(k, lo, hi) {
    const c = C(), w = c.walls[c.id], T = await line(), o = { p: V(), n: V(), t: V() }, sh = c.shoulder(k), s = w.uy(sh); let best = null, bc = 0;
    for (let du = -0.75; du <= 0.75; du += 0.05) for (let dy = -0.4; dy <= 0.65; dy += 0.05) {
      w.surf(s.u + du, s.y + dy, o); const P = o.p.clone().addScaledVector(o.n, 0.13); if (P.distanceTo(sh) > c.reach - 0.05) continue; const clear = Math.min(...w.holds.flatMap(h => h.slots.map((_, i) => w.gripPos(h, i, V()).distanceTo(P)))); const uy = w.uy(P), d = T.lineDist(c.line, uy.u, uy.y);
      if (d >= lo && d <= hi && clear > 0.3 && clear > bc) { bc = clear; best = { P, lineDist: r3(d), clear: r3(clear) }; }
    }
    return best;
  }
  async function decoys() {
    const out = [];
    for (const id of ['easy', 'mid', 'hard']) {
      q().fresh(); const w = C().walls[id];
      for (const [n, d] of w.decoys.entries()) {
        let row = { id, decoy: n, fail: 'never in reach' };
        for (let stop = 2; stop < w.holds.length && row.fail; stop++) {
          q().fresh(); await enter(id); q().dial(id, 3); if (stop > 2) await window.__climbDriver.run(id, { stop, preset: 'average' }); if (C().phase !== 'climb') break;
          const o = { p: V(), n: V(), t: V() }; w.surf(d.u, d.y, o); const P = o.p.clone().addScaledVector(o.n, 0.13);
          for (const k of ['L', 'R']) if (P.distanceTo(C().shoulder(k)) < C().reach - 0.04) { const q0 = C().slides, r = at(k, P); if (!r.inReach) continue; row = { id, decoy: n, hand: k, stop, cand: r.cand, felt: r.felt, got: r.got, slid: C().slides > q0, ok: r.felt === -1 && r.got === -1 }; break; }
        }
        out.push(row);
      }
    }
    leave(); return out;
  }
  async function help() {
    const out = {}; const data = () => JSON.parse(localStorage.getItem(KEY));
    q().fresh(); await enter('easy'); step(10); const near = await bare('L', 0, 0.45); q().off('L');
    const one = () => { C().S.pump = 10; at('L', near.P, 24); step(20); return [C().slides, C().last.help?.count ?? 0, C().last.help?.i ?? null]; };
    out.near = { lineDist: near.lineDist, clearOfHolds: near.clear, slides_helpCount_hold: [one(), one()] }; const d0 = found(); C().S.pump = 10; at('L', near.P, 24); out.near.third = [C().slides, C().last.help?.count ?? 0, C().last.help?.i ?? null]; out.near.dustCirclesAtThird = found() - d0; step(60); out.near.puffLeftAfter = found(); out.near.savedHelp = data().beta?.easy; out.near.more = [one(), one(), one(), one()];
    // a grip resets: take hold 2, then two slides give nothing, the third helps again
    const v = () => { const p = C().holdScreen(2, 0); return [p.x, p.y]; }; await window.__climbDriver.dragTo('L', v, 0, { pxPerFrame: 14, settle: 20 }); out.afterGrip = { gripped: C().hands.L.hold?.i ?? null, slideRun: C().slideRun }; q().off('L'); out.afterGrip.slides = [one(), one(), one()];
    // far from the line
    q().fresh(); await enter('easy'); step(10); let far = await bare('L', 0.63, 2), hand = 'L'; if (!far) { far = await bare('R', 0.63, 2); hand = 'R'; } q().off(hand); const f = []; for (let i = 0; i < 6; i++) { C().S.pump = 10; at(hand, far.P, 24); step(20); f.push([C().slides, C().slideRun, C().last.help?.count ?? 0]); } out.far = { hand, lineDist: far.lineDist, clearOfHolds: far.clear, slides_run_help: f };
    // two near, one far, two near: the row is broken
    q().fresh(); await enter('easy'); step(10); const n2 = await bare('L', 0, 0.45), f2 = await bare('L', 0.63, 2); if (f2) { q().off('L'); for (const p of [n2, n2, f2, n2, n2]) { C().S.pump = 10; at('L', p.P, 24); step(20); } out.broken = { help: C().last.help?.count ?? 0, run: C().slideRun }; }
    leave(); return out;
  }
  const topoDom = () => { const s = document.querySelector('svg.jt'); return { lines: [...s.querySelectorAll('.rl')].map(e => e.getAttribute('class') + ' ' + e.getAttribute('opacity') + '/' + e.getAttribute('stroke-width')), dots: s.querySelectorAll('circle.gl').length, glyphs: [...s.querySelectorAll('g.gl')].map(e => e.getAttribute('opacity')).join() }; };
  function openTopo(id = 'easy') { leave(); const g = G(); g.journal.hideSent(); g.journal.hide(); step(2); g.journal.show(); document.querySelector('[data-k="p-hub"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); const i = ['easy', 'mid', 'hard'].indexOf(id); document.querySelector(`[data-k="r${i}"]`).click(); return topoDom(); }
  async function beta() {
    const data = () => JSON.parse(localStorage.getItem(KEY)); q().fresh(); const out = { start: openTopo() }; G().journal.hide();
    for (let n = 1; n <= 5; n++) { await enter('easy'); const r = await window.__climbDriver.run('easy', { preset: 'average' }); step(300); out['top' + n] = { done: r.done, saved: data().beta?.easy, topo: openTopo() }; G().journal.hide(); }
    return out;
  }
  const reloaded = () => ({ beta: JSON.parse(localStorage.getItem(KEY)).beta?.easy, topo: openTopo(), sig: sig() });
  async function corrupt() {
    const out = [];
    for (const bad of ['"x"', '5', '[1,2]', 'null', '{"easy":"zz"}', '{"easy":{"n":"3","line":"01"}}', '{"easy":{"n":-2,"line":[0,1],"help":{}}}', '{"easy":{"n":1e99,"line":[0,1,99999,"a",-1,2.5,null],"help":[5,"x",777]}}', '{"easy":{"n":2,"line":[150,151]}}']) {
      leave(); localStorage.setItem(KEY, `{"hintsOver":true,"music":false,"ticks":{"easy":"2026-01-01"},"beta":${bad}}`);
      const before = openTopo(); G().journal.hide(); await enter('easy'); const r = await window.__climbDriver.run('easy', { preset: 'average' }); step(300); const d = JSON.parse(localStorage.getItem(KEY)); const after = openTopo(); G().journal.hide();
      out.push({ bad, line: before.lines.join(' + '), done: r.done, saved: d.beta?.easy, lineAfter: after.lines[0], oldTickKept: d.ticks?.easy });
    }
    leave(); localStorage.setItem(KEY, '{not json'); await enter('easy'); out.push({ bad: 'not json', tiers: C().tiers.join(''), topo: openTopo().lines.length }); G().journal.hide(); return out;
  }
  // driver at average from a fresh save, `n` attempts in a row on every route of a place (mastery builds up). Row: attempt, done, peak pump, pops, holds found / total at start, slides, retries
  async function attempts(place = 'hub', n = 5) {
    const g = G(), out = []; q().fresh(); leave(); if (g.place.id !== place) { g.goTo(place); step(30); }
    for (const b of [...g.active]) {
      const rows = [];
      for (let a = 1; a <= n; a++) { leave(); step(5); await enter(b.id); const known = C().tiers.filter(t => t > 0).length + '/' + C().tiers.length; const r = await window.__climbDriver.run(b.id, { preset: 'average' }); if (C().phase === 'climb') leave(); step(300); g.journal.hideSent(); step(5); rows.push([a, r.done ? 'done' : 'no', r.peak, r.pops, known, r.slides, r.retries, r.fail || ''].join(' ')); }
      out.push({ id: b.id, grade: b.grade, doneFirst: rows.findIndex(x => x.split(' ')[1] === 'done') + 1, rows });
    }
    return out;
  }
  window.__g13c = { release, radius, noFeel, slide, stages, ease, chalk, sig, decoys, help, beta, reloaded, corrupt, attempts, openTopo };
})();
