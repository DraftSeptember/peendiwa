// G4b measurements (browser, dev server with ?debug). await import('/scripts/climbDriver.js'); await import('/scripts/uiMeasure.js');
//   await __uiMeasure.item5()   chalk circle + target burst over >= 20 drags per hand, driven by the real route driver (dispatched pointer events only)
//   await __uiMeasure.item6()   rope vs stamina at 100/50/20/0, shape below 22%, position above the thumb zones
//   __uiMeasure.audit()         buttons >= 44, text >= 15 px (decorative 12-13 allowed), nothing within 8 px of the edge, clipped text, thumb-zone check for the current screen
(() => {
  const G = () => window.__game, C = () => G().climb, D = () => window.__climbDriver;
  const pip = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
  const st = a => (a.length ? [Math.min(...a).toFixed(3), (a.reduce((s, x) => s + x, 0) / a.length).toFixed(3), Math.max(...a).toFixed(3)] : null);
  const idle = () => { for (let i = 0; i < 700 && C().phase !== 'idle'; i++) G().step(1); };

  async function item5(routes = ['easy', 'mid', 'hard', 'easy', 'mid', 'hard']) {
    const g = G(), c = C(), K = c.reach, orig = g.step.bind(g); idle();
    const R = { samples: { L: 0, R: 0 }, drags: { L: 0, R: 0 }, burstNoCand: 0, candNoBurst: 0, burstErr: [], band4: [0, 0], band2: [0, 0], ratioNaive: [] }, gp = new g.THREE.Vector3(), a = new g.THREE.Vector2(), b = new g.THREE.Vector2(), cr = new g.THREE.Vector3(), tp = new g.THREE.Vector3(); const prev = { L: '', R: '' }; let tick = 0;
    g.step = (n = 1, dt = 1 / 60) => {
      orig(n, dt); if (c.phase !== 'climb') return;
      for (const k of ['L', 'R']) {
        const h = c.hands[k]; if (h.state !== 'drag') { prev[k] = h.state; continue; } if (prev[k] !== 'drag') R.drags[k]++; prev[k] = 'drag'; R.samples[k]++;
        const og = document.querySelector('#oh' + k), bu = og.querySelector('.bu'), shown = bu.style.display !== 'none';
        if (shown && !h.cand) R.burstNoCand++; if (!shown && h.cand) R.candNoBurst++;
        if (h.cand) { const r = bu.getBoundingClientRect(), t = c.holdScreen(h.cand.hold.i, h.cand.slot); R.burstErr.push(Math.hypot(r.left + r.width / 2 - t.x, r.top + r.height / 2 - t.y)); }
        if (tick++ % 5 === 0) {
          const pts = [...og.querySelector('.r1').getAttribute('d').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]]), sh = c.shoulder(k);
          const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length, rad = pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cy), 0) / pts.length;
          g.camera.updateMatrixWorld(); cr.setFromMatrixColumn(g.camera.matrixWorld, 0); tp.copy(sh).addScaledVector(cr, K); g.worldToScreen(sh, g.camera, a); g.worldToScreen(tp, g.camera, b); R.ratioNaive.push(rad / Math.hypot(b.x - a.x, b.y - a.y));
          for (const hold of c.holds) for (let s = 0; s < hold.slots.length; s++) {
            c.walls[c.id].gripPos(hold, s, gp); const dist = gp.distanceTo(sh), hs = c.holdScreen(hold.i, s), ins = pip([hs.x, hs.y], pts), bad = ins !== (dist < K);
            if (Math.abs(dist - K) >= 0.04) { R.band4[0]++; if (bad) R.band4[1]++; } if (Math.abs(dist - K) >= 0.02) { R.band2[0]++; if (bad) R.band2[1]++; }
          }
        }
      }
    };
    const out = []; try { for (const id of routes) { const r = await D().run(id); out.push([id, r.done, r.moves, r.retries]); idle(); if (R.drags.L >= 20 && R.drags.R >= 20 && out.length >= 3) break; } } finally { g.step = orig; g.journal.hideSent?.(); }
    return { runs: out, drags: R.drags, samples: R.samples, burstNoCand: R.burstNoCand, candNoBurst: R.candNoBurst, burstErrPx: st(R.burstErr), burstN: R.burstErr.length,
      holdClassified: { 'beyond 0.04 m (5%) of reach: checked/wrong': R.band4, 'beyond 0.02 m: checked/wrong': R.band2 }, radiusVsNaiveShoulderSphere: st(R.ratioNaive) };
  }

  // rope: fill length / track length (the 170 px bar) against the real stamina, shape attributes, and the rope box against the thumb zones. Needs a running climb (enters 'easy' itself).
  function item6() {
    const g = G(), c = C(); idle(); const b = g.boulders[0]; g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); g.step(30); g.modes.enterClimb('easy'); for (let i = 0; i < 300 && c.phase !== 'climb'; i++) g.step(1);
    const rope = document.getElementById('rope'), q = s => rope.querySelector(s), W = innerWidth, H = innerHeight, [zw, zh] = W >= 768 ? [260, 300] : [150, 230], rows = [];
    for (const v of [100, 50, 25, 20, 0]) {
      c.S.stamina = v; g.step(2); const tl = q('.tp').getTotalLength(), fl = q('.rf').getAttribute('d') ? q('.rf').getTotalLength() : 0, r = rope.getBoundingClientRect(), s = c.stamina;
      const overlapX = r.left < zw || r.right > W - zw;
      rows.push({ stamina: +s.toFixed(1), ropePct: +(fl / tl * 100).toFixed(1), errPct: +(Math.abs(fl / tl * 100 - s)).toFixed(2), low: rope.classList.contains('low'), fillW: q('.rf').getAttribute('stroke-width'), fillCol: q('.rf').getAttribute('stroke'), trackW: q('.tk').getAttribute('stroke-width'), fray: !!q('.rr').getAttribute('d'),
        rect: [r.left, r.top, r.right, r.bottom].map(Math.round), aboveZones: !(overlapX && r.bottom > H - zh), animation: getComputedStyle(rope).animationName });
    }
    c.S.stamina = 100; return { size: `${W}x${H}`, rows };
  }
  // items 3/4: what is on screen right now. Open cards are not checked against the thumb zones.
  async function audit() {
    const W = innerWidth, H = innerHeight, out = { btnSmall: [], textSmall: [], edge: [], clip: [], zone: [], buttons: 0, texts: 0 };
    const vis = e => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden') return false; } return true; };
    const ed = (n, r) => { if (r.width && (r.left < 8 || r.top < 8 || r.right > W - 8 || r.bottom > H - 8)) out.edge.push([n, [r.left, r.top, r.right, r.bottom].map(Math.round).join(',')]); };
    for (const b of document.querySelectorAll('#ui button')) if (vis(b)) { const r = b.getBoundingClientRect(); out.buttons++; if (r.width < 44 || r.height < 44) out.btnSmall.push([(b.getAttribute('aria-label') || b.textContent).slice(0, 20), Math.round(r.width), Math.round(r.height)]); ed('btn ' + (b.getAttribute('aria-label') || b.textContent).slice(0, 14), r); }
    const w = document.createTreeWalker(document.getElementById('ui'), NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const tx = n.textContent.trim(), p = n.parentElement; if (!tx || !vis(p) || p.closest('svg')) continue; out.texts++;
      const fs = parseFloat(getComputedStyle(p).fontSize); if (fs < 15 && !p.matches('.dots,.cnt')) out.textSmall.push([tx.slice(0, 16), fs]);
      const rg = document.createRange(); rg.selectNodeContents(n); const r = rg.getBoundingClientRect(); ed('text ' + tx.slice(0, 14), r);
      const box = p.closest('.inked'); if (box && !p.matches('.name')) { const b = box.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1) out.clip.push(['outside box', tx.slice(0, 16)]); }
      const sc = p.closest('.jin'); if (sc) { const b = sc.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1) out.clip.push(['outside scroll area', tx.slice(0, 16)]); }
    }
    for (const e of document.querySelectorAll('.jin')) if (vis(e)) { if (e.scrollHeight > e.clientHeight + 1) out.clip.push(['journal scrolls', e.scrollHeight - e.clientHeight + ' px']); if (e.scrollWidth > e.clientWidth + 1) out.clip.push(['journal wide', e.scrollWidth - e.clientWidth]); }
    if (!document.querySelector('.jr-back[style*="flex"]')) out.zone = (await import('/scripts/uiZones.js')).run().inZone;
    return out;
  }
  window.__uiMeasure = { item5, item6, audit, idle, st, pip };
})();
