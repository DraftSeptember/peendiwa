// CC1 browser case: contact sheets of the hero in the game itself (scripts/cc1Checks.mjs, through g7Shot.mjs, FREEZE=1, the creator closed). Page parameter sheet=bodies | matrix0 | matrix1 | matrix2 | hair | face.
// The camera is the creator's turntable (render/cam.js st.show): the figure stands still, the camera goes round it. Returns { png: data URL, cells, w, h }.
//  bodies   the three bodies, front / side / back (default clothes)
//  matrixN  body N in all 4 tops x 3 trousers (rows) x 4 hats (columns): every garment on this body, a three-quarter view
//  hair     the 7 hairstyles (rows) x 4 hats, front and back: head close-ups (body 2)
//  face     4 eyes x 4 brows (head close-ups), then the 8 skin tones with the first hairstyle
const L = await import('/src/data/look.js'), P = new URLSearchParams(location.search), which = P.get('sheet') || 'bodies', O = g.outfit, cv = g.renderer.domElement;
const set = (o = {}) => { const k = { b: 0, hs: 1, ey: 0, br: 0, tp: 0, pn: 0, ht: 2, sk: 3, hc: 0, ...o }; Object.assign(O.lk, { b: k.b, hs: k.hs, ey: k.ey, br: k.br, tp: k.tp, pn: k.pn, ht: k.ht }); O.skin = L.SKIN[k.sk]; O.hair = L.HAIR[k.hc]; O.top = o.top ?? '#2fa3a0'; O.pants = o.pants ?? '#d9683c'; O.hat = o.hat ?? '#f2b441'; };
const TOPC = ['#2fa3a0', '#e8743b', '#7a5cc7', '#f4ecd8'], PANTC = ['#d9683c', '#34437a', '#3a4240'], HATC = ['#f2b441', '#c0392b', '#5f8f4e', '#e0607e'];
g.hero.s.yaw = 0; g.cam.st.show = { ang: 0, d: 3.0, aimX: 0, aimY: 0.02 }; g.step(12, 0.3);
const cells = [];
function shot(ang, view = 'body', size = 300) {   // a crop of the picture round the figure, scaled to `size` px high
  g.cam.st.show = { ang, d: view === 'head' ? 1.7 : 3.0, aimX: 0, aimY: view === 'head' ? 0.52 : 0.02 }; g.step(2, 0.3); g.step(1, 0); g.draw();
  const p = g.hero.pose, a = g.worldToScreen(p.head, g.camera), b = g.worldToScreen(p.lFoot, g.camera), s = cv.width / g.lens.size.w, hh = Math.abs(b.y - a.y);
  let cx = (a.x + 0) * s, top, hgt;
  if (view === 'head') { hgt = hh * 0.42; top = a.y - hh * 0.2; } else { hgt = hh * 1.34; top = a.y - hh * 0.2; }
  top *= view === 'head' ? s : s; hgt *= s; const wid = hgt * (view === 'head' ? 0.9 : 0.62), c = document.createElement('canvas'); c.width = Math.round(size * (view === 'head' ? 0.9 : 0.62)); c.height = size;
  c.getContext('2d').drawImage(cv, Math.round(cx - wid / 2), Math.round(top), Math.round(wid), Math.round(hgt), 0, 0, c.width, c.height); return c;
}
const A = 0.55, SIDE = 1.57, BACK = 3.14;
if (which === 'bodies') { for (const [ang, extra] of [[A, {}], [SIDE, {}], [BACK, {}], [0.25, { tp: 1, pn: 1, top: TOPC[1], pants: PANTC[1], ht: 0, hs: 3 }], [0.25, { tp: 2, pn: 2, top: TOPC[2], pants: PANTC[2], ht: 1, hs: 4 }]]) for (let b = 0; b < 3; b++) { set({ b, ...extra }); cells.push(shot(ang, 'body', 380)); } var cols = 3; }   // rows: default clothes three-quarter / side / back, then a tank with shorts and a hoodie with leggings, front
else if (which.startsWith('matrix')) { const b = +which.slice(6); for (let tp = 0; tp < 4; tp++) for (let pn = 0; pn < 3; pn++) for (let ht = 0; ht < 4; ht++) { set({ b, tp, pn, ht, top: TOPC[tp], pants: PANTC[pn], hat: HATC[ht], hs: 1 + (tp + pn) % 6 }); cells.push(shot(A, 'body', 300)); } var cols = 4; }
else if (which === 'hair') { for (let hs = 0; hs < 7; hs++) for (const ang of [A, BACK]) for (let ht = 0; ht < 4; ht++) { set({ b: 1, hs, ht, hc: hs, hat: HATC[ht] }); cells.push(shot(ang, 'head', 200)); } var cols = 8; }
else if (which === 'face') { for (let ey = 0; ey < 4; ey++) for (let br = 0; br < 4; br++) { set({ ey, br, ht: 0, hs: 2 }); cells.push(shot(0.15, 'head', 220)); } for (let sk = 0; sk < 8; sk++) { set({ sk, ht: 0, hs: 1, ey: 2, br: 1 }); cells.push(shot(0.15, 'head', 220)); } var cols = 4; }
const w = cells[0].width, h = cells[0].height, rows = Math.ceil(cells.length / cols), sheet = document.createElement('canvas'); sheet.width = cols * w; sheet.height = rows * h;
const sc = sheet.getContext('2d'); sc.fillStyle = '#9fb7a8'; sc.fillRect(0, 0, sheet.width, sheet.height); cells.forEach((c, i) => sc.drawImage(c, (i % cols) * w, Math.floor(i / cols) * h));
sc.strokeStyle = '#26312f'; sc.lineWidth = 1; for (let i = 1; i < cols; i++) { sc.beginPath(); sc.moveTo(i * w, 0); sc.lineTo(i * w, sheet.height); sc.stroke(); } for (let j = 1; j < rows; j++) { sc.beginPath(); sc.moveTo(0, j * h); sc.lineTo(sheet.width, j * h); sc.stroke(); }
return { which, cells: cells.length, cols, rows, w: sheet.width, h: sheet.height, png: sheet.toDataURL('image/png') };
