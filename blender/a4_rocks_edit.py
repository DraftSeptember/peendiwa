# A4 round 4: rock lumps for the Sunlit Coast's beach boulders (lead's choice (a), 2026-12-19): small faceted rocks and ledge slabs against the foot and the sides of the boulders,
# so the big flat blocks read as stacked, chipped stone. ONE new object, Det_Coast_RockLumps (a 'Det_' prop: drawn only in the coast zone, no collider, counted in DET_MAX).
# It never touches the boulders themselves, boulders.json or the holds, and keeps clear of every coast problem's way: a corridor of 2.6 m round the line from the face to its walk marker
# and 2 m past it (the crash pad stands in it). Run on the A4 copy:  blender -b blender/island_world_a4.blend --python blender/a4_rocks_edit.py
import bpy, bmesh, json, math, os, random
from mathutils import Vector, geometry
here = os.path.dirname(os.path.abspath(bpy.data.filepath))
B = json.load(open(os.path.join(here, '..', 'public', 'island', 'boulders.json')))['boulders']
coast = [b for b in B if b['zone'] == 'coast']
RECT = (-180, 150, -70, 200)   # game x0, z0, x1, z1 of the coast zone (a little more at the south edge: the boulders at z 151-155)
def corridor_dist(x, z):       # game coordinates: distance from the nearest coast problem's way (face base -> marker -> 2 m past it)
    best = 1e9
    for b in coast:
        ax, az = b['base'][0], b['base'][2]; mx, mz = b['marker']; fx, fz = math.sin(b['yaw']), math.cos(b['yaw'])
        bx, bz = mx + fx * 2.0, mz + fz * 2.0; dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz
        t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / L2)); best = min(best, math.hypot(x - (ax + dx * t), z - (az + dz * t)))
    return best
terrain = [o for o in bpy.data.collections['01_Terrain'].all_objects if o.type == 'MESH']
dg = bpy.context.evaluated_depsgraph_get()
def ground(x, z):              # Blender terrain height under game (x, z): the terrain objects only (a ray over the whole scene would land on the boulders' tops)
    best = None
    for t in terrain:
        inv = t.matrix_world.inverted(); o = inv @ Vector((x, -z, 80.0)); d = (inv.to_3x3() @ Vector((0, 0, -1))).normalized()
        r = t.ray_cast(o, d)
        if r[0]: y = (t.matrix_world @ r[1]).z; best = y if best is None else max(best, y)
    return best if best is not None else 0.0
for old in [o for o in bpy.data.objects if o.name.startswith('Det_Coast_RockLumps')]: bpy.data.objects.remove(old)   # run twice = same result
for m in [m for m in bpy.data.meshes if m.name.startswith('Det_Coast_RockLumps') and m.users == 0]: bpy.data.meshes.remove(m)
rocks = []
for o in bpy.data.collections['03_Rocks'].all_objects:
    if not o.name.startswith('BeachBoulder'): continue
    vs = [o.matrix_world @ v.co for v in o.data.vertices]; gx = sum(v.x for v in vs) / len(vs); gz = -sum(v.y for v in vs) / len(vs)
    if RECT[0] <= gx <= RECT[2] and RECT[1] <= gz <= RECT[3]: rocks.append((o, vs, gx, gz))
print('A4ROCKS', [(o.name, round(x, 1), round(z, 1)) for o, _, x, z in rocks])
bm = bmesh.new(); made = {'lumps': 0, 'ledges': 0}; boxes = []
mat = rocks[0][0].material_slots[0].material if rocks and rocks[0][0].material_slots else None
def free(cx, cz, r):           # not touching another new piece (touching pieces would be settled as one item by the game)
    return all(math.hypot(cx - x, cz - z) > r + rr + 0.15 for x, z, rr in boxes)
def lump(cx, cz, r, hgt, y0, rng, tris=20):   # faceted icosahedron, flattened underneath
    res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0); vs = res['verts']
    for v in vs:
        v.co.x = cx + v.co.x * r * rng.uniform(0.85, 1.15); v.co.y = -cz + v.co.y * r * rng.uniform(0.85, 1.15)
        v.co.z = max(y0 + (v.co.z * 0.5 + 0.35) * hgt * rng.uniform(0.9, 1.1), y0 - 0.1) if v.co.z > -0.2 else y0 - 0.1
    for f in {f for v in vs for f in v.link_faces}: f.material_index = 0
    boxes.append((cx, cz, r)); made['lumps'] += 1
def ledge(cx, cz, ux, uz, w, d, hgt, zc, rng):   # a slab along the wall: u = outward direction, jittered box
    res = bmesh.ops.create_cube(bm, size=1.0); vs = res['verts']; px, pz = -uz, ux
    for v in vs:
        a, b, c = v.co.x * w * rng.uniform(0.85, 1.15), v.co.y * d * rng.uniform(0.85, 1.15), v.co.z * hgt * rng.uniform(0.85, 1.15)
        v.co = Vector((cx + px * a + ux * b, -(cz + pz * a + uz * b), zc + c))
    for f in {f for v in vs for f in v.link_faces}: f.material_index = 0
    boxes.append((cx, cz, w * 0.5)); made['ledges'] += 1
for o, vs, gx, gz in rocks:
    rng = random.Random(o.name); pts = [(v.x, -v.y) for v in vs]
    hull = geometry.convex_hull_2d([Vector(p) for p in pts]); H = [pts[i] for i in hull]
    top = max(v.z for v in vs); n_l = n_e = 0
    for k in range(14):
        th = (k + rng.uniform(-0.3, 0.3)) / 14 * math.tau; dx, dz = math.cos(th), math.sin(th); hit = None
        for i in range(len(H)):   # ray from the centre against the hull edge i
            (x1, z1), (x2, z2) = H[i], H[(i + 1) % len(H)]; ex, ez = x2 - x1, z2 - z1; den = dx * ez - dz * ex
            if abs(den) < 1e-9: continue
            t = ((x1 - gx) * ez - (z1 - gz) * ex) / den; s = ((x1 - gx) * dz - (z1 - gz) * dx) / den
            if t > 0 and 0 <= s <= 1: hit = (gx + dx * t, gz + dz * t, t)
        if not hit: continue
        px, pz = hit[0], hit[1]
        if n_l < 3 and k % 2 == 0:
            r = rng.uniform(1.2, 2.1); cx, cz = px + dx * r * 0.12, pz + dz * r * 0.12
            if corridor_dist(cx, cz) > r + 2.6 and free(cx, cz, r): lump(cx, cz, r, rng.uniform(1.5, 3.0), ground(cx, cz), rng); n_l += 1
        elif n_e < 2 and k % 2 == 1:
            w, d, h2 = rng.uniform(2.6, 4.4), rng.uniform(1.2, 1.8), rng.uniform(0.6, 1.0); cx, cz = px + dx * d * 0.3, pz + dz * d * 0.3
            if corridor_dist(cx, cz) > w * 0.6 + 2.6 and free(cx, cz, w * 0.5): ledge(cx, cz, dx, dz, w, d, h2, ground(px, pz) + top * rng.uniform(0.3, 0.55), rng); n_e += 1
mesh = bpy.data.meshes.new('Det_Coast_RockLumps'); bm.to_mesh(mesh); bm.free()
if mat: mesh.materials.append(mat)
ob = bpy.data.objects.new('Det_Coast_RockLumps', mesh); bpy.data.collections['07_Props'].objects.link(ob)
tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
print('A4LUMPS', made, 'tris', tris, 'material', mat.name if mat else None)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(here, 'island_world_a4.blend'), copy=True)
