# Onyx Tower apartment interior. python interior.py <out> <view> <samples> <W> <H>
# view: living | kitchen | bedroom (still) or pano_living | pano_kitchen | pano_bedroom (equirect)
import sys, time, math, random, os
A = sys.argv[1:]; sys.argv = sys.argv[:1]
import bpy, bmesh
out, view = A[0], A[1]; samples = int(A[2]); W, H = int(A[3]), int(A[4])
random.seed(3)
T0 = time.time()
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
sc = bpy.context.scene
DL = '/home/claude/real/dl/'
CEIL = 3.0; GROUND = -72.0

def P(m):
    m.use_nodes = True
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
def mat(name, col, rough=0.5, metal=0.0, emit=None, estr=0.0):
    m = bpy.data.materials.new(name); p = P(m)
    p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if emit: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = estr
    return m
def nodes(m):
    return m.node_tree.nodes, m.node_tree.links, next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
def box(loc, size, m, bevel=0.0, name='box'):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); b = bpy.context.object; b.scale = size; b.name = name
    if bevel:
        bpy.ops.object.transform_apply(scale=True); bv = b.modifiers.new('bv', 'BEVEL'); bv.width = bevel; bv.segments = 3
    b.data.materials.append(m); return b

# ---------- materials ----------
def oak():
    m = bpy.data.materials.new('oak'); N, L, p = nodes(m) if False else (None, None, None)
    m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); L.new(tc.outputs['Object'], mp.inputs['Vector'])
    # planks: brick texture gives plank layout, wave gives grain
    br = N.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = 1.8; br.inputs['Row Height'].default_value = 0.19
    br.inputs['Mortar Size'].default_value = 0.002; br.offset = 0.37; br.inputs['Color1'].default_value = (0.36, 0.22, 0.12, 1); br.inputs['Color2'].default_value = (0.30, 0.18, 0.10, 1)
    br.inputs['Mortar'].default_value = (0.08, 0.05, 0.03, 1); L.new(mp.outputs['Vector'], br.inputs['Vector'])
    wv = N.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 3; wv.inputs['Distortion'].default_value = 6; wv.inputs['Detail'].default_value = 4
    wv.bands_direction = 'X'; L.new(mp.outputs['Vector'], wv.inputs['Vector'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 0.35
    L.new(br.outputs['Color'], mx.inputs['A']); L.new(wv.outputs['Color'], mx.inputs['B']); L.new(mx.outputs['Result'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.32; p.inputs['Coat Weight'].default_value = 0.25; p.inputs['Coat Roughness'].default_value = 0.15
    bm = N.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.08; L.new(br.outputs['Fac'], bm.inputs['Height']); L.new(bm.outputs['Normal'], p.inputs['Normal'])
    return m
def marble(base=(0.86, 0.85, 0.83), vein=(0.35, 0.34, 0.33), name='marble'):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.6; nz.inputs['Detail'].default_value = 12; nz.inputs['Distortion'].default_value = 2.5
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    wv = N.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 0.8; wv.inputs['Distortion'].default_value = 14; wv.inputs['Detail'].default_value = 10
    L.new(nz.outputs['Color'], wv.inputs['Vector'])
    rp = N.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = 0.0; rp.color_ramp.elements[0].color = (*vein, 1)
    rp.color_ramp.elements[1].position = 0.06; rp.color_ramp.elements[1].color = (*base, 1)
    L.new(wv.outputs['Fac'], rp.inputs['Fac']); L.new(rp.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.12; return m
def fabric(col, name):
    m = mat(name, col, 0.9); N, L, p = nodes(m)
    p.inputs['Sheen Weight'].default_value = 0.6; p.inputs['Sheen Tint'].default_value = (1, 1, 1, 1)
    tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 400; L.new(tc.outputs['Object'], nz.inputs['Vector'])
    bm = N.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.2; L.new(nz.outputs['Fac'], bm.inputs['Height']); L.new(bm.outputs['Normal'], p.inputs['Normal'])
    return m
OAK = oak(); MARBLE = marble(); DARKMARBLE = marble((0.06, 0.06, 0.065), (0.22, 0.2, 0.18), 'nero')
PLASTER = mat('plaster', (0.84, 0.82, 0.78), 0.85)
CEILM = mat('ceiling', (0.9, 0.89, 0.87), 0.9)
WALNUT = mat('walnut', (0.12, 0.07, 0.045), 0.45)
BLACK = mat('blackmetal', (0.02, 0.02, 0.022), 0.35, 1.0)
BRASS = mat('brass', (0.8, 0.6, 0.33), 0.25, 1.0)
LACQ = mat('lacquer', (0.78, 0.76, 0.72), 0.3)
GREIGE = fabric((0.52, 0.47, 0.41), 'linen'); RUG = fabric((0.62, 0.58, 0.52), 'rug'); WHITE_LINEN = fabric((0.86, 0.84, 0.8), 'sheet')
TERRA = fabric((0.45, 0.22, 0.13), 'terracotta')
GLASS = bpy.data.materials.new('window'); gp = P(GLASS); gp.inputs['Transmission Weight'].default_value = 1.0; gp.inputs['Roughness'].default_value = 0.0
gp.inputs['Base Color'].default_value = (0.92, 0.96, 0.97, 1); gp.inputs['IOR'].default_value = 1.45
LIGHTM = mat('led', (1, 1, 1), 0.5, emit=(1.0, 0.82, 0.62), estr=25)

# ---------- shell: 12 x 8 m apartment, glass on south (y=0) and west (x=0) ----------
X1, Y1 = 12.0, 8.0
box((X1 / 2, Y1 / 2, -0.05), (X1 + 1, Y1 + 1, 0.1), OAK, name='floor')
box((X1 / 2, Y1 / 2, CEIL + 0.05), (X1 + 1, Y1 + 1, 0.1), CEILM, name='ceiling')
box((X1 / 2, Y1 + 0.1, CEIL / 2), (X1 + 0.4, 0.2, CEIL), PLASTER, name='wallN')
box((X1 + 0.1, Y1 / 2, CEIL / 2), (0.2, Y1 + 0.4, CEIL), PLASTER, name='wallE')
# slab edge outside + window mullions
box((X1 / 2, -0.35, -0.3), (X1 + 1, 0.6, 0.6), PLASTER); box((-0.35, Y1 / 2, -0.3), (0.6, Y1 + 1, 0.6), PLASTER)
box((X1 / 2, -0.03, CEIL / 2), (X1, 0.012, CEIL), GLASS, name='glassS'); box((-0.03, Y1 / 2, CEIL / 2), (0.012, Y1, CEIL), GLASS, name='glassW')
for i in range(0, 9):
    box((i * 1.5, -0.03, CEIL / 2), (0.06, 0.1, CEIL), BLACK)
for j in range(0, 6):
    box((-0.03, j * 1.6, CEIL / 2), (0.1, 0.06, CEIL), BLACK)
box((X1 / 2, -0.03, 0.02), (X1, 0.12, 0.05), BLACK); box((-0.03, Y1 / 2, 0.02), (0.12, Y1, 0.05), BLACK)
# bedroom partition: x=7.6 from y=0..5 (door gap y 3.9..4.9), wall y=5 from x=7.6..12
box((7.6, 1.95, CEIL / 2), (0.14, 3.9, CEIL), PLASTER, name='partA'); box((7.6, 4.95, 2.6), (0.14, 0.1, 0.8), PLASTER)
box((9.8, 5.0, CEIL / 2), (4.4, 0.14, CEIL), PLASTER, name='partB')
# ceiling cove + recessed downlights
for (x0, x1, y0, y1) in [(0.0, 7.5, 0.0, 8.0), (7.7, 12.0, 0.0, 4.9)]:
    pass
def downlight(x, y):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.045, depth=0.01, location=(x, y, CEIL - 0.001)); d = bpy.context.object; d.data.materials.append(LIGHTM)
    bpy.ops.object.light_add(type='SPOT', location=(x, y, CEIL - 0.02)); s = bpy.context.object
    s.data.energy = 80; s.data.spot_size = math.radians(70); s.data.spot_blend = 0.6; s.data.color = (1.0, 0.88, 0.74); s.data.shadow_soft_size = 0.05
for x in (1.5, 3.5, 5.5):
    for y in (1.5, 4.0, 6.5): downlight(x, y)
for x in (8.8, 10.8):
    for y in (1.3, 3.6): downlight(x, y)
# linear LED in a ceiling recess along the north kitchen run
box((2.8, Y1 - 0.75, CEIL - 0.005), (5.0, 0.04, 0.01), LIGHTM)

# ---------- kitchen (north wall, x 0.4..5.6) ----------
box((3.0, Y1 - 0.32, 0.45), (5.2, 0.64, 0.9), WALNUT, bevel=0.005)           # base cabinets
box((3.0, Y1 - 0.33, 0.92), (5.24, 0.68, 0.04), MARBLE, bevel=0.003)          # counter
box((3.0, Y1 - 0.01, 1.2), (5.24, 0.02, 0.56), MARBLE)                        # splashback
box((3.0, Y1 - 0.2, 2.1), (5.2, 0.4, 1.3), LACQ, bevel=0.004)                 # wall cabinets
for k in range(6): box((0.4 + 0.87 * (k + 0.5), Y1 - 0.41, 2.1), (0.005, 0.01, 1.28), BLACK)
box((1.5, Y1 - 0.3, 0.945), (0.6, 0.45, 0.01), BLACK)                         # cooktop
bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.012, depth=0.35, location=(4.3, Y1 - 0.12, 1.1)); bpy.context.object.data.materials.append(BRASS)
box((4.3, Y1 - 0.24, 1.27), (0.02, 0.26, 0.02), BRASS)                        # tap
box((4.3, Y1 - 0.35, 0.93), (0.6, 0.4, 0.02), mat('sink', (0.1, 0.1, 0.1), 0.3, 0.8))
# island with waterfall marble
box((3.0, 5.4, 0.47), (2.8, 1.0, 0.04), DARKMARBLE, bevel=0.003); box((3.0, 5.4, 0.94), (2.8, 1.0, 0.04), DARKMARBLE, bevel=0.003)
box((1.62, 5.4, 0.47), (0.04, 1.0, 0.94), DARKMARBLE); box((4.38, 5.4, 0.47), (0.04, 1.0, 0.94), DARKMARBLE)
box((3.0, 5.6, 0.45), (2.7, 0.55, 0.88), WALNUT)
# pendant lights over island
for x in (2.2, 3.0, 3.8):
    box((x, 5.4, CEIL - 0.45), (0.006, 0.006, 0.9), BLACK)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.13, location=(x, 5.4, CEIL - 0.98)); g = bpy.context.object; bpy.ops.object.shade_smooth()
    gm = mat('opal', (1, 0.95, 0.85), 0.3, emit=(1, 0.8, 0.55), estr=6); g.data.materials.append(gm)
    bpy.ops.object.light_add(type='POINT', location=(x, 5.4, CEIL - 0.98)); bpy.context.object.data.energy = 25; bpy.context.object.data.color = (1, 0.8, 0.55); bpy.context.object.data.shadow_soft_size = 0.12
# bar stools (simple)
for x in (2.2, 3.0, 3.8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.19, depth=0.06, location=(x, 4.6, 0.72)); bpy.context.object.data.materials.append(TERRA)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.02, depth=0.7, location=(x, 4.6, 0.35)); bpy.context.object.data.materials.append(BRASS)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.17, minor_radius=0.008, location=(x, 4.6, 0.25)); bpy.context.object.data.materials.append(BRASS)

# ---------- import helper ----------
def place(fn, loc, rot=0.0, scale=1.0):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=DL + fn)
    new = [o for o in bpy.data.objects if o not in before]; roots = [o for o in new if o.parent is None]
    for r in roots:
        r.location = (r.location[0] * scale + loc[0], r.location[1] * scale + loc[1], r.location[2] * scale + loc[2])
        r.rotation_mode = 'XYZ'; r.rotation_euler[2] += rot; r.scale = tuple(s * scale for s in r.scale)
    for o in new:
        if o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o, do_unlink=True)
    return roots

# ---------- living (x 0.4..7.4, y 0.4..4.4) ----------
box((4.4, 2.4, 0.006), (3.4, 3.0, 0.012), RUG, name='rug')
place('GlamVelvetSofa.glb', (3.0, 2.4, 0.0), math.pi / 2, 1.15)                 # sofa facing the windows/TV
# TV / media wall on the bedroom partition side? -> low console facing sofa along x, near glass is view; put walnut slat wall at x=7.5
for k in range(26): box((7.5, 0.2 + k * 0.15, 1.5), (0.04, 0.07, CEIL), WALNUT)
box((7.38, 2.1, 0.25), (0.42, 2.6, 0.4), WALNUT, bevel=0.01)
box((7.43, 2.1, 1.45), (0.03, 1.9, 1.07), mat('tv', (0.005, 0.005, 0.006), 0.1))
# coffee table: round travertine
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.55, depth=0.36, location=(4.7, 2.4, 0.18)); ct = bpy.context.object
bv = ct.modifiers.new('bv', 'BEVEL'); bv.width = 0.02; bv.segments = 3; ct.data.materials.append(marble((0.78, 0.7, 0.6), (0.6, 0.52, 0.42), 'travertine'))
# lounge chairs facing sofa
place('ChairDamaskPurplegold.glb', (4.7, 0.75, 0.0), math.pi + 0.3, 1.1)
place('DiffuseTransmissionPlant.glb', (0.55, 0.55, 0.0), 0.0, 2.2)
place('DiffuseTransmissionPlant.glb', (6.9, 0.5, 0.0), 1.2, 1.8)
# decor on coffee table: books + bowl
box((4.55, 2.45, 0.39), (0.3, 0.22, 0.05), mat('book', (0.15, 0.2, 0.25), 0.7)); box((4.57, 2.42, 0.435), (0.26, 0.2, 0.04), mat('book2', (0.7, 0.65, 0.55), 0.7))
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.12, location=(4.95, 2.3, 0.4)); bpy.context.object.scale[2] = 0.45; bpy.context.object.data.materials.append(BRASS)
# art on north wall above dining (abstract canvas)
def canvas(loc, size, rot):
    m = bpy.data.materials.new('art'); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.2; nz.inputs['Distortion'].default_value = 3
    L.new(tc.outputs['Object'], nz.inputs['Vector']); rp = N.new('ShaderNodeValToRGB'); rp.color_ramp.interpolation = 'CONSTANT'
    rp.color_ramp.elements[0].color = (0.85, 0.82, 0.75, 1); rp.color_ramp.elements[1].position = 0.55; rp.color_ramp.elements[1].color = (0.55, 0.3, 0.18, 1)
    e = rp.color_ramp.elements.new(0.68); e.color = (0.1, 0.12, 0.14, 1)
    L.new(nz.outputs['Fac'], rp.inputs['Fac']); L.new(rp.outputs['Color'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.8
    b = box(loc, size, m, bevel=0.005); b.rotation_euler[2] = rot
canvas((6.6, Y1 - 0.03, 1.6), (1.4, 0.04, 1.0), 0)
# dining (x 5.6..7.4, y 5.2..7.4): round table + chairs
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.6, depth=0.04, location=(6.4, 6.3, 0.75)); bpy.context.object.data.materials.append(OAK)
bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.12, depth=0.73, location=(6.4, 6.3, 0.37)); bpy.context.object.data.materials.append(WALNUT)
for k, a in enumerate((0.3, 1.9, 3.5, 5.1)):
    place('SheenChair.glb' if k % 2 else 'ChairDamaskPurplegold.glb', (6.4 + math.cos(a) * 0.85, 6.3 + math.sin(a) * 0.85, 0), a - math.pi / 2, 1.0)
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.32, depth=0.12, location=(6.4, 6.3, CEIL - 0.7)); pd = bpy.context.object; pd.data.materials.append(BRASS)
box((6.4, 6.3, CEIL - 0.32), (0.006, 0.006, 0.64), BLACK)
bpy.ops.object.light_add(type='SPOT', location=(6.4, 6.3, CEIL - 0.78)); s = bpy.context.object; s.data.energy = 60; s.data.spot_size = math.radians(90); s.data.color = (1, 0.8, 0.55)

# ---------- bedroom (x 7.7..12, y 0..4.9) ----------
box((10.2, 4.85, 0.25), (2.2, 0.14, 0.5), WALNUT)                               # headboard base
box((10.2, 4.88, 1.0), (2.6, 0.08, 1.3), fabric((0.33, 0.3, 0.27), 'headfab'), bevel=0.03)
box((10.2, 3.75, 0.2), (2.0, 2.1, 0.3), WALNUT, bevel=0.01)                    # bed base
box((10.2, 3.75, 0.47), (1.9, 2.0, 0.25), WHITE_LINEN, bevel=0.06)             # mattress
box((10.2, 3.4, 0.6), (2.0, 1.35, 0.05), GREIGE, bevel=0.025)                  # throw
for x in (9.65, 10.75):
    box((x, 4.55, 0.7), (0.7, 0.18, 0.4), WHITE_LINEN, bevel=0.08)
box((10.2, 4.4, 0.66), (0.5, 0.15, 0.3), TERRA, bevel=0.06)
for x in (8.75, 11.65):
    box((x, 4.6, 0.25), (0.5, 0.45, 0.5), WALNUT, bevel=0.01)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.11, depth=0.35, location=(x, 4.6, 0.68)); bpy.context.object.data.materials.append(LACQ)
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.2, radius2=0.13, depth=0.22, location=(x, 4.6, 0.95)); bpy.context.object.data.materials.append(mat('shade', (0.95, 0.9, 0.8), 0.8, emit=(1, 0.75, 0.5), estr=3))
    bpy.ops.object.light_add(type='POINT', location=(x, 4.6, 0.95)); bpy.context.object.data.energy = 15; bpy.context.object.data.color = (1, 0.75, 0.5)
box((10.2, 3.2, 0.006), (3.0, 2.6, 0.012), RUG)
box((10.2, 2.45, 0.22), (1.7, 0.48, 0.44), GREIGE, bevel=0.05); [box((x, 2.45, 0.03), (0.05, 0.4, 0.06), BLACK) for x in (9.45, 10.95)]   # small bench by window
canvas((7.69, 2.6, 1.6), (0.04, 1.2, 0.9), 0)
# entry corridor north of bedroom: closet wall
box((9.9, 7.65, 1.25), (4.2, 0.6, 2.5), LACQ, bevel=0.004)

# ---------- city outside (below / around) ----------
grass = mat('cgrass', (0.07, 0.11, 0.04), 0.9); asph = mat('casph', (0.05, 0.05, 0.055), 0.8)
box((6, 4, GROUND - 0.5), (4000, 4000, 1), grass)
for k in range(-12, 13):
    box((6 + k * 120, 4, GROUND + 0.02), (18, 4000, 0.04), asph); box((6, 4 + k * 120, GROUND + 0.02), (4000, 18, 0.04), asph)
facs = [mat('cb%d' % i, c, r) for i, (c, r) in enumerate([((0.55, 0.53, 0.5), 0.6), ((0.2, 0.22, 0.25), 0.15), ((0.68, 0.64, 0.58), 0.7), ((0.32, 0.34, 0.36), 0.25)])]
treem = mat('ctree', (0.04, 0.08, 0.025), 0.9)
random.seed(9)
cme = bpy.data.meshes.new('city'); cbm = bmesh.new()
def cbox(cx, cy, cz, sx, sy, sz, mi):
    r = bmesh.ops.create_cube(cbm, size=1.0)
    for v in r['verts']: v.co.x = v.co.x * sx + cx; v.co.y = v.co.y * sy + cy; v.co.z = v.co.z * sz + cz
    for f in {f for v in r['verts'] for f in v.link_faces}: f.material_index = mi
for i in range(-14, 15):
    for j in range(-14, 15):
        cx = 6 + i * 120 + 60; cy = 4 + j * 120 + 60
        for q in range(4):
            x = cx + random.uniform(-35, 35); y = cy + random.uniform(-35, 35)
            h = random.choice([9, 12, 15, 20, 28, 40]) * (1.8 if random.random() < 0.08 else 1)
            cbox(x, y, GROUND + h / 2, random.uniform(14, 34), random.uniform(14, 34), h, random.randrange(4))
        if random.random() < 0.6:
            for t in range(8):
                r_ = random.uniform(3, 5); cbox(cx + random.uniform(-50, 50), cy + random.uniform(-50, 50), GROUND + r_, r_ * 2, r_ * 2, r_ * 2, 4)
cbm.to_mesh(cme); cbm.free()
def hazify(m):
    N = m.node_tree.nodes; L = m.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); o = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    cdn = N.new('ShaderNodeCameraData'); f = N.new('ShaderNodeMath'); f.operation = 'DIVIDE'; f.inputs[1].default_value = -900
    L.new(cdn.outputs['View Distance'], f.inputs[0]); e = N.new('ShaderNodeMath'); e.operation = 'EXPONENT'; L.new(f.outputs[0], e.inputs[0])
    inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; L.new(e.outputs[0], inv.inputs[1])
    em = N.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (0.62, 0.72, 0.86, 1); em.inputs['Strength'].default_value = 3.0
    mx = N.new('ShaderNodeMixShader'); L.new(inv.outputs[0], mx.inputs[0]); L.new(p.outputs[0], mx.inputs[1]); L.new(em.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0])
for m in facs + [treem, grass, asph]: hazify(m)
for m in facs + [treem]: cme.materials.append(m)
city = bpy.data.objects.new('city', cme); sc.collection.objects.link(city)
print('city built', time.time() - T0)

# ---------- world: physical sky + mist ----------
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True; N = world.node_tree.nodes; L = world.node_tree.links; N.clear()
sky = N.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_elevation = math.radians(22); sky.sun_rotation = math.radians(200)
try: sky.sun_disc = True
except Exception: pass
bg = N.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value = 0.35; o_ = N.new('ShaderNodeOutputWorld')
L.new(sky.outputs[0], bg.inputs[0]); L.new(bg.outputs[0], o_.inputs[0])
bpy.ops.object.light_add(type='SUN', rotation=(math.radians(68), 0, math.radians(-160)))
sun = bpy.context.object; sun.data.energy = 4.5; sun.data.angle = math.radians(0.6); sun.data.color = (1, 0.93, 0.83)
print('scene built', time.time() - T0)
# ---------- cameras ----------
cd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
VIEWS = {   # loc, yaw(deg, 0 = +Y, 90 = -X), pitch, lens
    'living':  ((7.1, 3.9, 1.3), 118, -4, 17),
    'kitchen': ((6.2, 2.0, 1.45), 30, -6, 20),
    'bedroom': ((11.85, 1.2, 1.35), 62, -5, 15),
    'view':    ((4.0, 3.0, 1.5), 200, -2, 24),
}
PANOS = {'pano_living': (6.0, 3.4, 1.45), 'pano_kitchen': (4.9, 4.4, 1.45), 'pano_bedroom': (9.6, 1.4, 1.45), 'pano_test': (3.6, 1.8, 1.5)}
cd.clip_start = 0.05; cd.clip_end = 5000; cd.sensor_width = 36
if view in PANOS:
    cam.location = PANOS[view]; cam.rotation_euler = (math.radians(90), 0, 0)   # forward = +Y
    cd.type = 'PANO'
    try: cd.panorama_type = 'EQUIRECTANGULAR'
    except Exception: cd.cycles.panorama_type = 'EQUIRECTANGULAR'
    if view == 'pano_test':   # markers: red at +Y (forward), green at +X, blue at -X
        for (loc, c) in [((3.6, 7.0, 1.5), (1, 0, 0)), ((11.0, 1.8, 1.5), (0, 1, 0)), ((0.6, 1.8, 1.5), (0, 0, 1))]:
            box(loc, (0.6, 0.6, 0.6), mat('mk', c, 0.5, emit=c, estr=20))
else:
    loc, yaw, pitch, lens = VIEWS[view]; cam.location = loc; cd.lens = lens
    cam.rotation_euler = (math.radians(90 + pitch), 0, math.radians(yaw))
    cd.shift_y = -pitch / 90 * 0  # keep simple

sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 4; sc.cycles.glossy_bounces = 4; sc.cycles.transmission_bounces = 8; sc.cycles.volume_bounces = 0
sc.cycles.light_sampling_threshold = 0.01
try: sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
except Exception: pass
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.view_settings.exposure = float(os.environ.get('EXP', '0.0'))
sc.render.filepath = out; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 92
t = time.time(); bpy.ops.render.render(write_still=True); print('render s', round(time.time() - t, 1))
