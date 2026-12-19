# A4 (2026-12-19): small hand-made additions to the Kenney camp props, kept INSIDE each prop's old bounding box (so props.bin's footprint circle and height, which the game's
# colliders are made from, stay byte-identical; scripts/a4PropsCheck.mjs compares them).
#   tents (LIB_tent_*): four tent pegs at the corners, a rug at the door side
#   canoes (LIB_canoe): three seats (thwarts) across the hull and a paddle lying in it
# Run on a copy: blender -b blender/island_world.blend --python blender/a4_props_edit.py   (saves blender/island_world_a4.blend, never the original)
import bpy, bmesh, os
here = os.path.dirname(os.path.abspath(bpy.data.filepath))
def slot(me, prefix):
    for i, m in enumerate(me.materials):
        if m and m.name.startswith(prefix): return i
    raise KeyError(prefix)
def new_mat(name, rgb):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*rgb, 1.0); m.diffuse_color = (*rgb, 1.0); return m
def mat_slot(me, m):
    if m.name not in [x.name for x in me.materials if x]: me.materials.append(m)
    return [x.name if x else '' for x in me.materials].index(m.name)
def box(bm, cx, cy, cz, sx, sy, sz, mi):
    r = bmesh.ops.create_cube(bm, size=1.0); vs = r['verts']
    for v in vs: v.co.x = cx + v.co.x * sx; v.co.y = cy + v.co.y * sy; v.co.z = cz + v.co.z * sz
    for f in {f for v in vs for f in v.link_faces}: f.material_index = mi
def peg(bm, x, y, mi):   # a 4-sided stake, leaning a little outward, head just under the roof line
    r = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=4, radius1=0.006, radius2=0.011, depth=0.07)
    for v in r['verts']: v.co.x += x + (0.008 if x > 0 else -0.008) * (v.co.z + 0.035) / 0.07; v.co.y += y; v.co.z += 0.02
    for f in {f for v in r['verts'] for f in v.link_faces}: f.material_index = mi
rug_m, pillow_m = new_mat('a4_Rug', (0.20, 0.42, 0.46)), new_mat('a4_RugEdge', (0.93, 0.80, 0.52))
paddle_m = None
rep = {}
for name in ['LIB_tent_detailedOpen', 'LIB_tent_smallOpen', 'LIB_tent_detailedClosed']:
    me = bpy.data.meshes[name]; xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; x0, x1, y1 = min(xs), max(xs), max(ys); n0 = len(me.polygons)
    bm = bmesh.new(); bm.from_mesh(me); wi = slot(me, 'wood'); ri = mat_slot(me, rug_m); ei = mat_slot(me, pillow_m)
    hx, hy = x1 - 0.05, 0.28
    for sx in (-1, 1):
        for sy in (-1, 1): peg(bm, sx * hx, sy * hy, wi)
    box(bm, 0.0, y1 - 0.045, 0.004, 0.17, 0.085, 0.008, ri)      # the rug
    box(bm, 0.0, y1 - 0.045, 0.0105, 0.17, 0.012, 0.005, ei)    # a cream stripe across it
    bm.to_mesh(me); bm.free(); me.update(); rep[name] = (n0, len(me.polygons))
me = bpy.data.meshes['LIB_canoe']; n0 = len(me.polygons); bm = bmesh.new(); bm.from_mesh(me); wi = slot(me, 'wood')
for y in (-0.30, 0.0, 0.30): box(bm, 0.0, y, 0.082, 0.19, 0.03, 0.008, wi)   # seats, inside the hull's width (+-0.15 outside)
box(bm, 0.045, 0.02, 0.070, 0.016, 0.34, 0.008, wi)                           # a paddle shaft
box(bm, 0.045, -0.20, 0.070, 0.05, 0.10, 0.008, wi)                           # its blade
bm.to_mesh(me); bm.free(); me.update(); rep['LIB_canoe'] = (n0, len(me.polygons))

# the notice board: three paper notes pinned in the dark recess (the recess face is at y 0.017, the frame's front at y -0.0175: the notes stay behind the frame's front)
paper_m = new_mat('a4_Paper', (0.93, 0.86, 0.66))
me = bpy.data.meshes['LIB_sign']; n0 = len(me.polygons); bm = bmesh.new(); bm.from_mesh(me); pi = mat_slot(me, paper_m)
for cx, cz, sx, sz in ((-0.075, 0.215, 0.05, 0.065), (0.0, 0.235, 0.045, 0.055), (0.075, 0.205, 0.05, 0.07)): box(bm, cx, 0.0135, cz, sx, 0.007, sz, pi)
bm.to_mesh(me); bm.free(); me.update(); rep['LIB_sign'] = (n0, len(me.polygons))

# the cove's three rowboats (Rowboat_Cove: 9 loose pieces per boat, in world coordinates): a rail along each side's top edge (pulled inward so the group's footprint does not grow),
# and an oar lying across the seats
from mathutils import Vector
import collections
ob = bpy.data.objects['Rowboat_Cove']; me = ob.data; n0 = len(me.polygons); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
seen, isl = set(), []
for f in bm.faces:
    if f.index in seen: continue
    st, g = [f], []; seen.add(f.index)
    while st:
        c = st.pop(); g.append(c)
        for e in c.edges:
            for nb in e.link_faces:
                if nb.index not in seen: seen.add(nb.index); st.append(nb)
    isl.append(g)
assert len(isl) == 27, len(isl)
wood_i = slot(me, 'M_WoodWeathered')
def prism(bm, pts, mi):   # a box from 8 points (bottom 4, top 4)
    vs = [bm.verts.new(p) for p in pts]
    for q in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        try: bm.faces.new([vs[i] for i in q]).material_index = mi
        except ValueError: pass
    return vs
for b in range(3):
    parts = isl[b * 9:(b + 1) * 9]; allv = {v for g in parts for f in g for v in f.verts}
    cx = sum(v.co.x for v in allv) / len(allv); cy = sum(v.co.y for v in allv) / len(allv)
    ex = max(v.co.x for v in allv) - min(v.co.x for v in allv); ey = max(v.co.y for v in allv) - min(v.co.y for v in allv)
    for g in parts[:5]:   # the five sides/ends: single quads reaching z 0.60
        tv = [v for f in g for v in f.verts if v.co.z > 0.59]
        if len(tv) != 2: continue
        a, c2 = tv[0].co.copy(), tv[1].co.copy(); mid = (a + c2) / 2; u = Vector((cx - mid.x, cy - mid.y, 0.0))
        if u.length < 1e-6: continue
        u.normalize(); h = 0.045; pts = []
        for z in (0.535, 0.598):
            for sgn in (-1, 1): pts += [Vector((a.x + u.x * (0.055 + sgn * h), a.y + u.y * (0.055 + sgn * h), z)), Vector((c2.x + u.x * (0.055 + sgn * h), c2.y + u.y * (0.055 + sgn * h), z))]
        # order: bottom (a-,c-,c+,a+) then top the same
        bot = [pts[0], pts[1], pts[3], pts[2]]; top = [pts[4], pts[5], pts[7], pts[6]]; prism(bm, bot + top, wood_i)
    along_x = ex > ey; L = 2.3; ox, oy = (0.0, 0.2) if along_x else (0.2, 0.0)
    if along_x: box(bm, cx + ox, cy + oy, 0.52, L, 0.04, 0.03, wood_i); box(bm, cx + ox + L / 2 + 0.2, cy + oy, 0.52, 0.5, 0.15, 0.015, wood_i)
    else: box(bm, cx + ox, cy + oy, 0.52, 0.04, L, 0.03, wood_i); box(bm, cx + ox, cy + oy + L / 2 + 0.2, 0.52, 0.15, 0.5, 0.015, wood_i)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
bm.to_mesh(me); bm.free(); me.update(); rep['Rowboat_Cove'] = (n0, len(me.polygons))
print('A4EDIT', rep)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(here, 'island_world_a4.blend'), copy=True)
