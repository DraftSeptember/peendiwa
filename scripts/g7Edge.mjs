// G7 item 3 metric: stair-step count along a ground-shadow edge in a PNG screenshot (no packages: tiny PNG decoder).
// node scripts/g7Edge.mjs file.png x0 x1 y0 y1   -> for each column x in [x0,x1) finds the first row in [y0,y1) whose luminance drops below the midpoint
// of the strip's lit and shaded levels; reports edge pixels, "steps" (|dy| >= 1 between neighbouring columns that reverse the previous step's sign, i.e. zig-zag) and mean |second difference|.
import fs from 'node:fs'; import zlib from 'node:zlib';
function decode(buf) {
  let p = 8, w, h, idat = []; while (p < buf.length) { const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8); if (type === 'IHDR') { w = buf.readUInt32BE(p + 8); h = buf.readUInt32BE(p + 12); } if (type === 'IDAT') idat.push(buf.subarray(p + 8, p + 8 + len)); p += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = 3, stride = w * bpp, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) { const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0; let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } out[y * stride + x] = v & 255; } }
  return { w, h, d: out };
}
const [file, x0, x1, y0, y1] = [process.argv[2], ...process.argv.slice(3).map(Number)], im = decode(fs.readFileSync(file));
const lum = (x, y) => { const i = (y * im.w + x) * 3; return 0.3 * im.d[i] + 0.59 * im.d[i + 1] + 0.11 * im.d[i + 2]; };
let lo = 255, hi = 0; for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) { const l = lum(x, y); lo = Math.min(lo, l); hi = Math.max(hi, l); }
const mid = (lo + hi) / 2, e = [];
for (let x = x0; x < x1; x++) { let r = -1; for (let y = y0; y < y1; y++) if (lum(x, y) < mid) { r = y; break; } e.push(r); }
let zig = 0, d2 = 0, n = 0, prev = 0; for (let i = 1; i < e.length; i++) { if (e[i] < 0 || e[i - 1] < 0) continue; const d = e[i] - e[i - 1]; if (d !== 0) { if (prev !== 0 && Math.sign(d) !== Math.sign(prev)) zig++; prev = d; } if (i > 1 && e[i - 2] >= 0) { d2 += Math.abs(e[i] - 2 * e[i - 1] + e[i - 2]); n++; } }
if (process.env.DUMP) console.log(e.filter((_, i) => i % 8 === 0).join(" "));
console.log(JSON.stringify({ file, cols: e.length, zigzag: zig, meanAbs2nd: +(d2 / Math.max(1, n)).toFixed(3) }));
