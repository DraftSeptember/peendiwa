// Per-frame climb metrics (browser, ?debug). await import('/scripts/climbMonitor.js'); __climbMon.start(); ...drive...; __climbMon.report()
// Wraps __game.step. Samples only frames where climb.phase is climb / blend / top / exit (not fall).
(() => {
  const g = () => window.__game, J = ['head', 'neck', 'chest', 'hips', 'tail', 'lSh', 'rSh', 'lEl', 'rEl', 'lHand', 'rHand', 'lKnee', 'rKnee', 'lFoot', 'rFoot'];
  let orig = null, m = null, prev = null, prevPhase = null;
  const fresh = () => ({ frames: 0, arm: { min: 9, max: 0 }, pop: 0, popAt: null, elbowOut: 0, elbowN: 0, kneeOut: 0, kneeN: 0, minClear: 9, minClearJoint: '', reachMargin: 1e9, fall: 0, pops: [] });
  function sample() {
    const G = g(), C = G.climb, ph = C.phase, p = C.pose, w = C.S.wall;
    if (!['climb', 'blend', 'top', 'exit'].includes(ph) || !w) { prev = null; prevPhase = ph; return; }
    m.frames++;
    for (const [a, b, c] of [['lSh', 'lEl', 'lHand'], ['rSh', 'rEl', 'rHand']]) for (const d of [p[a].distanceTo(p[b]), p[b].distanceTo(p[c])]) { m.arm.min = Math.min(m.arm.min, d); m.arm.max = Math.max(m.arm.max, d); }
    if (prev && prevPhase === ph) for (const j of J) { const d = p[j].distanceTo(prev[j]); { if (d > m.pop) { m.pop = d; m.popAt = j + '@' + ph; } if (d > 0.15 && m.pops.length < 12) m.pops.push([j, +d.toFixed(2), ph, m.frames, C.feet.L.t < 1 ? 'Lstep' : '', C.feet.R.t < 1 ? 'Rstep' : '', C.hands.L.state, C.hands.R.state, +p.hips.distanceTo(prev.hips).toFixed(3)]); } }
    if (ph === 'climb') {
      const mid = new G.THREE.Vector3(), n = C.S.wall.right;
      for (const [s, e, h, sd, key] of [['lSh', 'lEl', 'lHand', 1, 'elbow'], ['rSh', 'rEl', 'rHand', -1, 'elbow'], ['lHip', 'lKnee', 'lFoot', 1, 'knee'], ['rHip', 'rKnee', 'rFoot', -1, 'knee']]) {
        const a = s.endsWith('Hip') ? p.hips.clone().addScaledVector(n, sd * 0.1) : p[s]; mid.addVectors(a, p[h]).multiplyScalar(0.5);
        const off = p[e].clone().sub(mid); const lat = off.dot(n) * sd; // outward = away from the body centre line
        if (key === 'elbow') { m.elbowN++; if (lat > -0.01) m.elbowOut++; } else { m.kneeN++; if (lat > -0.01) m.kneeOut++; }
      }
      const o = { p: new G.THREE.Vector3(), n: new G.THREE.Vector3(), t: new G.THREE.Vector3() };
      for (const j of ['hips', 'chest', 'head', 'lSh', 'rSh', 'lKnee', 'rKnee', 'lEl', 'rEl']) { const c = w.clearance(p[j], o); if (c < m.minClear) { m.minClear = c; m.minClearJoint = j; } }
      const W = innerWidth, H = innerHeight;
      for (const k of ['L', 'R']) { const sh = C.shoulder(k); for (let a = 0; a < 8; a++) { const ang = a / 8 * Math.PI * 2, q = sh.clone().addScaledVector(w.right, Math.cos(ang) * 0.78).addScaledVector(new G.THREE.Vector3(0, 1, 0), Math.sin(ang) * 0.78), s = G.worldToScreen(q, G.camera); m.reachMargin = Math.min(m.reachMargin, s.x, W - s.x, s.y, H - s.y); } }
    }
    if (!prev) prev = Object.fromEntries(J.map(j => [j, p[j].clone()])); else for (const j of J) prev[j].copy(p[j]);
    prevPhase = ph;
  }
  window.__climbMon = {
    start() { const G = g(); m = fresh(); prev = null; if (!orig) { orig = G.step; G.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { orig(1, dt); sample(); } }; } },
    stop() { if (orig) { g().step = orig; orig = null; } },
    report() { const r = JSON.parse(JSON.stringify(m)); r.armDevPct = +(Math.max(r.arm.max - 0.39, 0.39 - r.arm.min) / 0.39 * 100).toFixed(3); r.elbowOutPct = +(100 * m.elbowOut / (m.elbowN || 1)).toFixed(1); r.kneeOutPct = +(100 * m.kneeOut / (m.kneeN || 1)).toFixed(1); return r; },
  };
})();
