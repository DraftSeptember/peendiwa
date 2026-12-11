# G-I4 (docs/world/BLENDER_ISLAND.md 3): the island in island_world.blend -> the game's data files in public/island/.
# Run inside Blender with island_world.blend open:
#   Text editor: open this file, Run Script (writes to //../public/island next to the .blend unless PEENDIWA_OUT is set), or
#   exec(open(path).read()); export_island(out_dir)
# far tree shape: a 5-sided cone over the crown (5 triangles), and a 3-sided trunk spike for palms only.
# Writes height.bin, backdrop.bin, trees.bin, kits.bin, props.bin, markers.json. The game never opens the .blend.
# Axes: Blender X east, Y north, Z up -> game x = X, y = Z, z = -Y. Sea level: the water plane (Z 0) = game y 0.
# Colours: each material's colour is baked into sRGB vertex colours (Principled Base Color, a Color Ramp at its middle, the terrain's own
# 'Col' attribute, M_Rock's moss on up-facing faces). Nothing in the scene is changed; the two decimated tree kits are made on temporary
# meshes that are removed again. Same scene in = same bytes out (sorted names, fixed rounding, no time stamps).
import bpy, bmesh, struct, json, os, math, hashlib
from mathutils import Vector

VERSION = 1
CELL_BACK = 8            # backdrop terrain grid (m); the 2 m terrain is far too dense for a far mesh
BACK_MAX = 10000         # backdrop triangle cap (design 3)
KIT_MAX = 300            # near tree kit triangle cap
PROPS_MAX = 8000         # props drawn from afar (in every scene)
DET_MAX = 4000           # 'Det_*' detail props: drawn only in their own zone (the game's FAR_SKIP), so they cost only there
DETAIL = ('Det_', 'Mono_Detail')   # detail objects: no rock footprint (no collider), and Det_ props are near-only
SKIP_PROPS = {'ChalkLines'}   # thin chalk marks on the Monolith and the azure cliffs: the climbing cards draw their own

# ---------------------------------------------------------------------------------------------------------------------------------- colours
def lin2srgb(c):
    c = max(0.0, min(1.0, c))
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
def rgb8(c): return tuple(int(round(lin2srgb(v) * 255)) for v in c[:3])

def ramp_at(node, t):
    return list(node.color_ramp.evaluate(t))[:3]

def socket_color(s, depth=0):
    """a representative linear colour for a colour socket (None = vertex colour)"""
    if not s.is_linked or depth > 6:
        v = s.default_value
        return list(v)[:3] if hasattr(v, '__len__') else [v, v, v]
    n = s.links[0].from_node
    if n.type == 'VALTORGB': return ramp_at(n, 0.75 if len(n.color_ramp.elements) > 2 else 0.5)
    if n.type == 'VERTEX_COLOR': return None
    if n.type == 'MIX' and n.data_type == 'RGBA':
        a, b = socket_color(n.inputs[6], depth + 1), socket_color(n.inputs[7], depth + 1)
        if a is None or b is None: return a or b
        f = 0.0 if n.inputs[0].is_linked else n.inputs[0].default_value   # a linked factor (M_Rock: moss by slope) is handled per face
        return [a[i] * (1 - f) + b[i] * f for i in range(3)]
    if n.type in ('RGB',): return list(n.outputs[0].default_value)[:3]
    for i in n.inputs:
        if i.type == 'RGBA': return socket_color(i, depth + 1)
    return [0.5, 0.5, 0.5]

MAT = {}
def mat_info(m):
    """(linear colour or None for vertex colours, moss colour or None)"""
    if m is None: return ([0.6, 0.6, 0.6], None)
    if m.name in MAT: return MAT[m.name]
    col, moss = list(m.diffuse_color)[:3], None
    if m.use_nodes and m.node_tree:
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b:
            s = b.inputs['Base Color']; col = socket_color(s)
            if s.is_linked and s.links[0].from_node.type == 'MIX' and s.links[0].from_node.inputs[0].is_linked:
                mix = s.links[0].from_node; col = socket_color(mix.inputs[6]); moss = socket_color(mix.inputs[7])
    MAT[m.name] = (col, moss); return MAT[m.name]

# ---------------------------------------------------------------------------------------------------------------------------------- meshes
def game(v): return (v[0], v[2], -v[1])

def mesh_tris(me, mw, vcol=None):
    """triangles of a mesh in game coords with sRGB colour per corner: [(p0, p1, p2, c0, c1, c2)]"""
    me.calc_loop_triangles()
    nm = mw.to_3x3().inverted().transposed()
    mats = list(me.materials)
    out = []
    for t in me.loop_triangles:
        m = mats[t.material_index] if t.material_index < len(mats) else None
        base, moss = mat_info(m)
        ps = [game(mw @ me.vertices[i].co) for i in t.vertices]
        if base is None and vcol is not None:
            cs = [rgb8(vcol[li].color) for li in t.loops]
        else:
            c = base or [0.6, 0.6, 0.6]
            if moss is not None:   # M_Rock: Map Range(normal.z + noise 0.5, 1.05..1.2) -> moss on faces that face up
                nz = (nm @ t.normal).normalized().z
                f = max(0.0, min(1.0, (nz + 0.5 - 1.05) / 0.15))
                c = [c[i] * (1 - f) + moss[i] * f for i in range(3)]
            cs = [rgb8(c)] * 3
        out.append((ps, cs))
    return out

def corner_colors(me):
    a = me.color_attributes.get('Col') if hasattr(me, 'color_attributes') else None
    if a is None: return None
    if a.domain == 'CORNER': return a.data
    # point colours -> per corner
    return [a.data[l.vertex_index] for l in me.loops]

class Block:
    """an indexed mesh: Int16 positions (q m per unit), sRGB bytes, Uint16/32 index; flat shading is done in the game"""
    def __init__(self): self.v, self.c, self.i, self.key = [], [], [], {}
    def add(self, tris):
        for ps, cs in tris:
            for p, c in zip(ps, cs):
                k = (round(p[0], 3), round(p[1], 3), round(p[2], 3), c)
                j = self.key.get(k)
                if j is None: j = self.key[k] = len(self.v); self.v.append(k[:3]); self.c.append(c)
                self.i.append(j)
        return self
    @property
    def tris(self): return len(self.i) // 3
    def pack(self):
        m = max([abs(x) for p in self.v for x in p] + [1.0])
        q = max(0.001, math.ceil(m / 32000 * 1000) / 1000)
        nv, ni = len(self.v), len(self.i)
        b = struct.pack('<IIf', nv, ni, q)
        b += struct.pack('<%dh' % (nv * 3), *[int(round(x / q)) for p in self.v for x in p])
        b += bytes([x for c in self.c for x in c])
        b += b'\0' * ((-len(b)) % 4)
        b += struct.pack('<%d%s' % (ni, 'H' if nv < 65536 else 'I'), *self.i)
        b += b'\0' * ((-len(b)) % 4)
        return b

def sstr(s):
    e = s.encode('utf8'); b = struct.pack('<B', len(e)) + e
    return b + b'\0' * ((-len(b)) % 4)

def obj_tris(o, evaluated=False):
    if evaluated:
        dg = bpy.context.evaluated_depsgraph_get(); oe = o.evaluated_get(dg); me = oe.to_mesh()
        try: return mesh_tris(me, o.matrix_world, corner_colors(me))
        finally: oe.to_mesh_clear()
    return mesh_tris(o.data, o.matrix_world, corner_colors(o.data))

def coll(name): return sorted([o for o in bpy.data.collections[name].all_objects if o.type == 'MESH'], key=lambda o: o.name)

def bbox(o):
    ps = [game(o.matrix_world @ Vector(c)) for c in o.bound_box]
    return [min(p[i] for p in ps) for i in range(3)], [max(p[i] for p in ps) for i in range(3)]

r3 = lambda v: [round(x, 2) for x in v]

# ---------------------------------------------------------------------------------------------------------------------------------- export
def export_island(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    report = {}
    terr = bpy.data.objects['Terrain_Island']; me = terr.data
    nv = len(me.vertices); n = int(round(math.sqrt(nv))); assert n * n == nv, 'terrain is not a square grid'
    co = [0.0] * (nv * 3); me.vertices.foreach_get('co', co)
    x0, y0 = co[0], co[1]; cell = round(co[3] - co[0], 6); assert abs(co[n * 3 + 1] - y0 - cell) < 1e-4, 'terrain rows run along +Y'
    H = [[0.0] * n for _ in range(n)]   # H[row by game z ascending][col by x]
    for k in range(nv): i, j = k % n, k // n; H[n - 1 - j][i] = co[k * 3 + 2]
    gz0 = -(y0 + (n - 1) * cell)   # game z of row 0 (Blender's north edge)
    # ---- height.bin: Uint16 cm over a base
    base = math.floor(min(min(r) for r in H)); step = 0.01
    hb = b'PIH1' + struct.pack('<IIfffff', n, n, x0, gz0, cell, base, step)
    hb += struct.pack('<%dH' % (n * n), *[int(round((h - base) / step)) for r in H for h in r])
    open(os.path.join(out_dir, 'height.bin'), 'wb').write(hb)

    # terrain colours (linear, per point)
    ca = me.color_attributes.get('Col'); C = [[None] * n for _ in range(n)]
    pc = [0.0] * (nv * 4); ca.data.foreach_get('color', pc)
    for k in range(nv): i, j = k % n, k // n; C[n - 1 - j][i] = pc[k * 4:k * 4 + 3]

    # ---- backdrop.bin: the terrain on a coarse grid (heights + colours averaged over each point's cell) and the rock: Monolith (part 1), rocks (part 3: never cut)
    st = int(round(CELL_BACK / cell)); m = (n - 1) // st + 1; half = st // 2
    bh, bc = [], []
    for J in range(m):
        for I in range(m):
            j, i = J * st, I * st; bh.append(H[j][i])
            acc = [0.0, 0.0, 0.0]; k = 0
            for jj in range(max(0, j - half), min(n, j + half + 1)):
                for ii in range(max(0, i - half), min(n, i + half + 1)):
                    c = C[jj][ii]; acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; k += 1
            bc.append(rgb8([a / k for a in acc]))
    cells = sum(1 for J in range(m - 1) for I in range(m - 1) if max(bh[J * m + I], bh[J * m + I + 1], bh[(J + 1) * m + I], bh[(J + 1) * m + I + 1]) >= -2.5)
    blocks = []
    mono = Block(); feet = []
    for o in coll('04_Monolith'):
        mono.add(obj_tris(o))
        if o.name.startswith(DETAIL): continue   # cracks, ledges, ropes and bolts on the faces: drawn, but not a footprint
        a, c = bbox(o); feet.append(((a[0] + c[0]) / 2, (a[2] + c[2]) / 2, min(c[0] - a[0], c[2] - a[2]) / 2, c[1]))
    blocks.append(('monolith', 1, mono))
    rock = Block()
    for o in coll('03_Rocks'):
        if o.name.startswith('MossBoulder'): continue   # Kenney boulders: props of the woods
        rock.add(obj_tris(o))
        if o.name.startswith(DETAIL): continue
        a, c = bbox(o); feet.append(((a[0] + c[0]) / 2, (a[2] + c[2]) / 2, min(c[0] - a[0], c[2] - a[2]) / 2, c[1]))
    blocks.append(('rocks', 3, rock))
    back_tris = cells * 2 + sum(b.tris for _, _, b in blocks)
    assert back_tris <= BACK_MAX, 'backdrop %d triangles > %d' % (back_tris, BACK_MAX)
    bb = b'PIB1' + struct.pack('<IIfff', m, m, x0, gz0, CELL_BACK)
    bb += struct.pack('<%dh' % (m * m), *[int(round(h * 100)) for h in bh])
    bb += bytes([x for c in bc for x in c]); bb += b'\0' * ((-len(bb)) % 4)
    bb += struct.pack('<I', len(blocks))
    for name, part, b in blocks: bb += sstr(name) + struct.pack('<I', part) + b.pack()
    bb += struct.pack('<I', len(feet)) + b''.join(struct.pack('<ffff', *f) for f in feet)   # rock footprints (x, z, radius, top) for the zones' colliders
    open(os.path.join(out_dir, 'backdrop.bin'), 'wb').write(bb)
    report['backdrop'] = {'tris': back_tris, 'terrain': cells * 2, **{nm: b.tris for nm, _, b in blocks}}

    # ---- kits.bin: one kit per Kenney model the vegetation uses: near (the model, decimated to KIT_MAX), far (a 5-sided cone over the crown, none for bushes)
    veg = coll('06_Vegetation')
    kinds = sorted({o.data.name for o in veg})
    kb = b'PIK1' + struct.pack('<I', len(kinds)); kit_rep = {}
    for kn in kinds:
        src = bpy.data.meshes[kn]
        tmp_me = src.copy(); tmp = bpy.data.objects.new('_gi4_tmp', tmp_me); bpy.context.scene.collection.objects.link(tmp)
        try:
            tris_now = sum(len(p.vertices) - 2 for p in src.polygons)
            if tris_now > KIT_MAX:
                d = tmp.modifiers.new('dec', 'DECIMATE'); d.ratio = (KIT_MAX - 4) / tris_now; d.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get(); oe = tmp.evaluated_get(dg); em = oe.to_mesh()
            from mathutils import Matrix
            near = Block().add(mesh_tris(em, Matrix.Identity(4)))
            oe.to_mesh_clear()
        finally:
            bpy.data.objects.remove(tmp); bpy.data.meshes.remove(tmp_me)
        assert near.tris <= KIT_MAX, kn
        # crown: faces of the leaf material (leafs*, grass) -> height range and radius; trunk radius from the bark faces near the ground
        leaf, bark = [], []
        mats = list(src.materials)
        for p in src.polygons:
            mn = mats[p.material_index].name if p.material_index < len(mats) and mats[p.material_index] else ''
            for vi in p.vertices: (leaf if ('leaf' in mn or 'grass' in mn) else bark).append(src.vertices[vi].co)
        bush = 'plant_' in kn
        far = Block()
        lc = rgb8(mat_info(next((m for m in mats if m and ('leaf' in m.name or 'grass' in m.name)), None))[0])
        if leaf and not bush:
            z0, z1 = min(v.z for v in leaf), max(v.z for v in leaf); r = max(math.hypot(v.x, v.y) for v in leaf) * 0.85
            apex = (0.0, z1, 0.0)
            ring = [(math.cos(k / 5 * 6.2832) * r, z0, -math.sin(k / 5 * 6.2832) * r) for k in range(5)]
            far.add([((ring[k], apex, ring[(k + 1) % 5]), (lc, lc, lc)) for k in range(5)])
            if z0 > 0.6 * z1:   # a palm: the bare trunk shows from afar; one thin 3-sided spike under the crown
                tc = rgb8(mat_info(next((m for m in mats if m and 'Bark' in m.name or (m and 'wood' in m.name.lower())), None))[0])
                tr = 0.05; tb = [(math.cos(k / 3 * 6.2832) * tr, 0.0, -math.sin(k / 3 * 6.2832) * tr) for k in range(3)]
                far.add([((tb[k], (0.0, z0, 0.0), tb[(k + 1) % 3]), (tc, tc, tc)) for k in range(3)])
        low = [v for v in bark if v.z < 0.3]
        trunk = max([math.hypot(v.x, v.y) for v in low] + [0.0]) if low else 0.0
        kb += sstr(kn.replace('LIB_', '')) + struct.pack('<If', 1 if bush else 0, trunk) + near.pack() + far.pack()
        kit_rep[kn.replace('LIB_', '')] = [near.tris, far.tris]
    open(os.path.join(out_dir, 'kits.bin'), 'wb').write(kb)
    report['kits'] = kit_rep

    # ---- trees.bin: kind, yaw, scale (h, v), position; 12 bytes each, sorted by name
    tb = b'PIT1' + struct.pack('<I', len(veg))
    for o in veg:
        x, y, z = game(o.matrix_world.translation); yaw = o.rotation_euler.z % (2 * math.pi)
        tb += struct.pack('<BBHHhhh', kinds.index(o.data.name), int(round(yaw / (2 * math.pi) * 256)) % 256, int(round(o.scale.x * 100)), int(round(o.scale.z * 100)),
                          int(round(x / 0.02)), int(round(y / 0.02)), int(round(z / 0.02)))
    open(os.path.join(out_dir, 'trees.bin'), 'wb').write(tb)
    report['trees'] = len(veg)

    # ---- props.bin: structures and props (groups by name), and the Kenney moss boulders; each with its footprint (centre, radius) and top
    groups = {}
    for o in coll('05_Structures'): groups.setdefault(o.name.split('_')[0], []).append(o)
    for o in coll('07_Props'):
        if o.name not in SKIP_PROPS: groups.setdefault(o.name, []).append(o)
    for o in coll('03_Rocks'):
        if o.name.startswith('MossBoulder'): groups.setdefault(o.name, []).append(o)
    pb = b'PIP1' + struct.pack('<I', len(groups)); ptris = dtris = 0; prop_rep = {}
    for g in sorted(groups):
        b = Block(); lo, hi = [1e9] * 3, [-1e9] * 3
        for o in groups[g]:
            b.add(obj_tris(o, evaluated=bool(o.modifiers)))
            a, c = bbox(o); lo = [min(lo[i], a[i]) for i in range(3)]; hi = [max(hi[i], c[i]) for i in range(3)]
        cx, cz = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
        pb += sstr(g) + struct.pack('<fffff', cx, cz, max(hi[0] - lo[0], hi[2] - lo[2]) / 2, lo[1], hi[1]) + b.pack()
        if g.startswith('Det_'): dtris += b.tris
        else: ptris += b.tris
        prop_rep[g] = b.tris
    assert ptris <= PROPS_MAX, 'props %d triangles > %d' % (ptris, PROPS_MAX)
    assert dtris <= DET_MAX, 'detail props %d triangles > %d' % (dtris, DET_MAX)
    open(os.path.join(out_dir, 'props.bin'), 'wb').write(pb)
    report['props'] = ptris; report['detail'] = dtris

    # ---- markers.json: the M_<id> empties (09_Markers), the coastline (h = 0) and the bounding boxes of the objects the layout is measured from
    mk = {}
    mc = bpy.data.collections.get('09_Markers')
    for o in sorted(mc.all_objects if mc else [], key=lambda o: o.name):
        if not o.name.startswith('M_'): continue
        e = {'pos': r3(game(o.matrix_world.translation))}
        if abs(o.rotation_euler.z) > 1e-6: e['yaw'] = round(math.degrees(o.rotation_euler.z), 1)
        if abs(o.scale.x - 1) > 1e-6 or abs(o.scale.y - 1) > 1e-6: e['size'] = [round(o.scale.x * 2, 2), round(o.scale.y * 2, 2)]
        mk[o.name[2:]] = e
    objs = {}
    for cn in ('03_Rocks', '04_Monolith', '05_Structures', '07_Props'):
        for o in coll(cn):
            a, c = bbox(o); objs[o.name] = {'min': r3(a), 'max': r3(c)}
    data = {'version': VERSION, 'frame': 'game: m, x = Blender X (east), y = Z (up), z = -Y (south); sea y 0',
            'source': os.path.basename(bpy.data.filepath), 'outline': coastline(H, x0, gz0, cell), 'markers': mk, 'objects': objs, 'report': report}
    open(os.path.join(out_dir, 'markers.json'), 'w', newline='\n').write(json.dumps(data, indent=1, sort_keys=True) + '\n')

    sums = {f: hashlib.sha1(open(os.path.join(out_dir, f), 'rb').read()).hexdigest()[:12] for f in sorted(os.listdir(out_dir)) if f.endswith(('.bin', '.json'))}
    print(json.dumps({'report': report, 'sha1': sums, 'bytes': {f: os.path.getsize(os.path.join(out_dir, f)) for f in sums}}))
    return report

# the coastline: the h = 0 contour of the terrain (marching squares on a 4 m grid), the longest loop, simplified to ~6 m
def coastline(H, x0, z0, cell, step=2, tol=6.0):
    n = len(H); segs = []
    P = lambda i, j: (x0 + i * cell, z0 + j * cell)
    def cut(a, b, ha, hb): t = ha / (ha - hb); return (round(a[0] + (b[0] - a[0]) * t, 3), round(a[1] + (b[1] - a[1]) * t, 3))
    for j in range(0, n - step, step):
        for i in range(0, n - step, step):
            q = [(i, j), (i + step, j), (i + step, j + step), (i, j + step)]
            hs = [H[b][a] for a, b in q]; ps = [P(a, b) for a, b in q]
            pts = [cut(ps[k], ps[(k + 1) % 4], hs[k], hs[(k + 1) % 4]) for k in range(4) if (hs[k] > 0) != (hs[(k + 1) % 4] > 0)]
            if len(pts) == 2: segs.append(tuple(pts))
            elif len(pts) == 4: segs += [(pts[0], pts[1]), (pts[2], pts[3])]
    adj = {}
    for a, b in segs: adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    seen, loops = set(), []
    for s in sorted(adj):
        if s in seen: continue
        loop = [s]; seen.add(s); cur = s
        while True:
            nx = next((q for q in adj[cur] if q not in seen), None)
            if nx is None: break
            loop.append(nx); seen.add(nx); cur = nx
        loops.append(loop)
    best = max(loops, key=len)
    def dp(pts):
        if len(pts) < 3: return pts
        a, b = pts[0], pts[-1]; L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1e-9
        d = [abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L for p in pts[1:-1]]
        k = max(range(len(d)), key=lambda i: d[i]) + 1
        return dp(pts[:k + 1])[:-1] + dp(pts[k:]) if d[k - 1] > tol else [a, b]
    half = len(best) // 2
    s = dp(best[:half + 1])[:-1] + dp(best[half:] + [best[0]])[:-1]
    return [[round(p[0], 1), round(p[1], 1)] for p in s]

if __name__ == '__main__':
    export_island(os.environ.get('PEENDIWA_OUT') or bpy.path.abspath('//../public/island'))
