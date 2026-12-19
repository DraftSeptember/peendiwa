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
print('A4EDIT', rep)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(here, 'island_world_a4.blend'), copy=True)
