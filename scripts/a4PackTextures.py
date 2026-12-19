# A4: packs Poly Haven 1k diffuse + nor_gl maps (CC0, see blender/CREDITS.md) into public/island/tex_*.webp.  python -I scripts/a4PackTextures.py <folder with <asset>/Diffuse.jpg and nor_gl.jpg> <out folder>
import sys, os, numpy as np
from PIL import Image, ImageFilter
SRC = sys.argv[1] if len(sys.argv) > 1 else 'dl/src'; OUT = sys.argv[2] if len(sys.argv) > 2 else 'out'; os.makedirs(OUT, exist_ok=True); S = 512
def load(a, m, mode='RGB'):
    return Image.open(f'{SRC}/{a}/{m}.jpg').convert(mode).resize((S, S), Image.LANCZOS)
def lum(a, rad=40, gain=1.0):
    im = load(a, 'Diffuse', 'L'); x = np.asarray(im, np.float32) / 255
    big = Image.fromarray((np.tile(x, (3, 3)) * 255).astype(np.uint8))
    bl = np.asarray(big.filter(ImageFilter.GaussianBlur(rad)), np.float32)[S:2*S, S:2*S] / 255
    d = (x - bl) * gain + 0.5          # high-pass: the detail only, the game's own colour does the rest
    # stretch to use the range
    lo, hi = np.percentile(d, 1), np.percentile(d, 99); d = (d - lo) / (hi - lo)
    return np.clip(d, 0, 1)
def nrm(a):
    n = np.asarray(load(a, 'nor_gl'), np.float32) / 255
    return n[..., 0], n[..., 1]
def save(name, r, g, b, q=78):
    im = Image.fromarray((np.stack([r, g, b], -1) * 255).round().astype(np.uint8))
    im.save(f'{OUT}/{name}.webp', quality=q, method=6); print(name, os.path.getsize(f'{OUT}/{name}.webp'))
    im.save(f'{OUT}/{name}_preview.png')
for nm, a in (('rock', 'rock_boulder_dry'), ('cliff', 'cliff_side')):
    nx, ny = nrm(a); save(nm, lum(a), nx, ny)
save('ground', lum('coast_sand_01'), lum('forrest_ground_01'), lum('rocky_trail'))
save('cloth', lum('weathered_planks', 30), lum('rough_linen', 12), lum('denim_fabric', 12))
