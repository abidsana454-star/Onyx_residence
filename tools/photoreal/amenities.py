# Onyx Tower amenities: python amenities.py <out> <scene> <samples> <W> <H>   scene: pool | lobby | lounge
import sys
_src = open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'interior.py')).read().split('\n')
exec('\n'.join(_src[:74]))                       # header, helpers, materials (mat, box, nodes, OAK, MARBLE, ...)
exec('\n'.join(_src[131:142]))                   # place() importer
SCENE = view
GROUND = {'pool': -95.0, 'lounge': -95.0, 'lobby': -0.3}[SCENE]
DUSK = SCENE == 'lounge'
_city = '\n'.join(_src[198:244]).replace("    r = bmesh.ops.create_cube(cbm, size=1.0)", "    if abs(cx - 9) < 60 and abs(cy - 6) < 60: return\n    r = bmesh.ops.create_cube(cbm, size=1.0)")
exec(_city)                   # city + world + sun (patched below)

def litwindows(m, density=0.35):
    N = m.node_tree.nodes; L = m.node_tree.links; o = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    mix_prev = o.inputs[0].links[0].from_node
    tc = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sp.inputs[0])
    ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'; L.new(sp.outputs['X'], ad.inputs[0]); L.new(sp.outputs['Y'], ad.inputs[1])
    cb = N.new('ShaderNodeCombineXYZ'); L.new(ad.outputs[0], cb.inputs['X']); L.new(sp.outputs['Z'], cb.inputs['Y'])
    br = N.new('ShaderNodeTexBrick'); br.offset = 0; br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = 2.2; br.inputs['Row Height'].default_value = 3.2
    br.inputs['Mortar Size'].default_value = 0.45; br.inputs['Mortar'].default_value = (0, 0, 0, 1)
    br.inputs['Color1'].default_value = (0, 0, 0, 1); br.inputs['Color2'].default_value = (1.0, 0.62, 0.3, 1); br.inputs['Bias'].default_value = -0.55
    L.new(cb.outputs[0], br.inputs['Vector'])
    em = N.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 1.2; L.new(br.outputs['Color'], em.inputs['Color'])
    ad2 = N.new('ShaderNodeAddShader'); L.new(mix_prev.outputs[0], ad2.inputs[0]); L.new(em.outputs[0], ad2.inputs[1]); L.new(ad2.outputs[0], o.inputs[0])

def set_sun(el, rot, energy, col, sky_str):
    sky.sun_elevation = math.radians(el); sky.sun_rotation = math.radians(rot)
    bg.inputs['Strength'].default_value = sky_str
    sun.rotation_euler = (math.radians(90 - el), 0, math.radians(rot)); sun.data.energy = energy; sun.data.color = col
def aim(loc, target, lens):
    cd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = loc; cd.lens = lens; cd.sensor_width = 36; cd.clip_start = 0.05; cd.clip_end = 6000
    dx, dy = target[0] - loc[0], target[1] - loc[1]
    cam.rotation_euler = (math.radians(90 + target[2]), 0, math.atan2(dy, dx) - math.pi / 2)
def water_mat():
    m = bpy.data.materials.new('water'); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (0.75, 0.93, 0.95, 1); p.inputs['Transmission Weight'].default_value = 1; p.inputs['IOR'].default_value = 1.33; p.inputs['Roughness'].default_value = 0.02
    tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.5; nz.inputs['Detail'].default_value = 6
    L.new(tc.outputs['Object'], nz.inputs['Vector']); bm = N.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.12; bm.inputs['Distance'].default_value = 0.05
    L.new(nz.outputs['Fac'], bm.inputs['Height']); L.new(bm.outputs['Normal'], p.inputs['Normal'])
    va = N.new('ShaderNodeVolumeAbsorption'); va.inputs['Color'].default_value = (0.35, 0.8, 0.85, 1); va.inputs['Density'].default_value = 0.35
    L.new(va.outputs[0], next(n for n in N if n.type == 'OUTPUT_MATERIAL').inputs['Volume']); return m
def tiles(col=(0.55, 0.68, 0.7)):
    m = bpy.data.materials.new('tile'); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    br = N.new('ShaderNodeTexBrick'); br.offset = 0; br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = 0.1; br.inputs['Row Height'].default_value = 0.1
    br.inputs['Mortar Size'].default_value = 0.004; br.inputs['Color1'].default_value = (*col, 1); br.inputs['Color2'].default_value = tuple(c * 0.85 for c in col) + (1,)
    br.inputs['Mortar'].default_value = (0.8, 0.8, 0.78, 1); tc = N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'], br.inputs['Vector'])
    L.new(br.outputs['Color'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.2; return m
def wood_deck():
    m = OAK.copy(); m.name = 'deck'; return m
BALGLASS = GLASS
def balustrade(x0, y0, x1, y1):
    L_ = math.hypot(x1 - x0, y1 - y0); b = box(((x0 + x1) / 2, (y0 + y1) / 2, 0.55), (L_, 0.02, 1.1), BALGLASS); b.rotation_euler[2] = math.atan2(y1 - y0, x1 - x0)
    t = box(((x0 + x1) / 2, (y0 + y1) / 2, 1.11), (L_, 0.05, 0.03), BLACK); t.rotation_euler[2] = b.rotation_euler[2]
def lounger(x, y, rot=0):
    parts = [box((x, y, 0.15), (0.7, 2.0, 0.3), WALNUT, bevel=0.01), box((x, y + 0.2, 0.36), (0.66, 1.5, 0.12), WHITE_LINEN, bevel=0.04)]
    bk = box((x, y - 0.75, 0.55), (0.66, 0.7, 0.12), WHITE_LINEN, bevel=0.04); bk.rotation_euler[0] = math.radians(-40)
def umbrella(x, y, col=(0.9, 0.88, 0.82)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.025, depth=2.6, location=(x, y, 1.3)); bpy.context.object.data.materials.append(WALNUT)
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=1.5, radius2=0.05, depth=0.5, location=(x, y, 2.45)); c = bpy.context.object; c.data.materials.append(fabric(col, 'canvas'))
    box((x, y, 0.05), (0.5, 0.5, 0.1), GRANITE if 'GRANITE' in globals() else BLACK)
GRANITE = mat('granite', (0.06, 0.06, 0.065), 0.35)
TRAV = marble((0.8, 0.74, 0.66), (0.66, 0.6, 0.52), 'trav'); TRAV.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.45

if SCENE == 'pool':
    set_sun(7, 250, 3.5, (1.0, 0.72, 0.45), 0.3)
    # deck with a 16 x 6 m hole for the pool (x 0..16, y 0..6); infinity edge at x = 16
    box((-4, 3, -0.1), (8, 22, 0.2), TRAV); box((8, -4.5, -0.1), (16, 7, 0.2), TRAV); box((8, 10.5, -0.1), (16, 9, 0.2), TRAV)
    tm = tiles(); box((8, 3, -1.5), (16, 6, 0.1), tm); box((8, -0.05, -0.75), (16, 0.1, 1.5), tm); box((8, 6.05, -0.75), (16, 0.1, 1.5), tm); box((-0.05, 3, -0.75), (0.1, 6, 1.5), tm)
    box((16.05, 3, -0.9), (0.1, 6, 1.4), tm); box((16.4, 3, -0.45), (0.6, 6.0, 0.5), tm)   # infinity weir + catch gutter
    box((8, 3, -0.78), (16.2, 6, 1.42), water_mat())
    for k in range(4):
        lounger(1.5 + k * 3.4, -2.2); 
        if k < 3: umbrella(3.2 + k * 3.4, -3.4)
    for y in (-8, 15): balustrade(-8, y, 16, y)
    balustrade(16, -8, 16, -0.5); balustrade(16, 6.5, 16, 15)
    place('DiffuseTransmissionPlant.glb', (-1.0, -1.4, 0), 0, 2.4); place('DiffuseTransmissionPlant.glb', (15.0, 8.5, 0), 1.0, 2.6)
    box((-1.0, -1.4, 0.25), (0.8, 0.8, 0.5), GRANITE); box((15.0, 8.5, 0.25), (0.9, 0.9, 0.5), GRANITE)
    place('GlamVelvetSofa.glb', (6, 10.5, 0), math.pi, 1.0); place('SheenChair.glb', (9.5, 9.5, 0), math.pi + 0.6, 1.0)
    aim((-1.3, 0.9, 0.85), (20, 3.4, -2), 22)
elif SCENE == 'lobby':
    set_sun(32, 160, 5.0, (1, 0.95, 0.88), 0.35)
    LX, LY, LH = 18, 12, 7.0
    FL = marble((0.86, 0.82, 0.76), (0.6, 0.56, 0.5), 'lobbyfloor'); FL.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.2
    box((LX / 2, LY / 2, -0.05), (LX + 1, LY + 1, 0.1), FL); box((LX / 2, LY / 2, LH + 0.05), (LX + 1, LY + 1, 0.1), CEILM)
    box((LX / 2, LY + 0.1, LH / 2), (LX + 0.4, 0.2, LH), PLASTER); box((-0.1, LY / 2, LH / 2), (0.2, LY + 0.4, LH), TRAV)
    for k in range(70): box((LX - 0.05, 0.2 + k * 0.17, LH / 2), (0.05, 0.08, LH), WALNUT)          # slat wall east
    box((LX + 0.12, LY / 2, LH / 2), (0.2, LY + 0.4, LH), WALNUT)
    box((LX / 2, -0.03, LH / 2), (LX, 0.015, LH), GLASS)                                              # glass front (south)
    for i in range(0, 10): box((i * 2.0, -0.03, LH / 2), (0.08, 0.14, LH), BLACK)
    box((LX / 2, -0.03, 3.6), (LX, 0.14, 0.08), BLACK)
    # reception
    box((13.5, 9.0, 0.55), (4.2, 1.0, 1.1), DARKMARBLE, bevel=0.005); box((13.5, 9.0, 1.12), (4.3, 1.1, 0.04), BRASS)
    box((13.5, 8.48, 0.04), (4.1, 0.02, 0.04), LIGHTM)
    bpy.ops.object.text_add(location=(13.5, LY - 0.05, 3.2), rotation=(math.radians(90), 0, 0))
    tx = bpy.context.object; tx.data.body = 'O N Y X'; tx.data.size = 0.9; tx.data.extrude = 0.03; tx.data.align_x = 'CENTER'; tx.data.materials.append(BRASS)
    # ring chandelier
    bpy.ops.mesh.primitive_torus_add(major_radius=2.4, minor_radius=0.05, major_segments=96, location=(7, 5.5, 4.8)); bpy.context.object.data.materials.append(mat('ringled', (1, 1, 1), 0.3, emit=(1, 0.85, 0.65), estr=18))
    bpy.ops.mesh.primitive_torus_add(major_radius=1.7, minor_radius=0.04, major_segments=96, location=(7, 5.5, 4.4)); bpy.context.object.data.materials.append(BRASS)
    for k in range(6):
        a = k * math.pi / 3; box((7 + math.cos(a) * 2.4, 5.5 + math.sin(a) * 2.4, 5.9), (0.006, 0.006, 2.2), BLACK)
    bpy.ops.object.light_add(type='POINT', location=(7, 5.5, 4.6)); bpy.context.object.data.energy = 900; bpy.context.object.data.color = (1, 0.82, 0.6); bpy.context.object.data.shadow_soft_size = 1.5
    # lounge group
    box((7, 5.5, 0.006), (5.2, 3.6, 0.012), RUG)
    place('GlamVelvetSofa.glb', (7, 6.9, 0), math.pi, 1.15); place('GlamVelvetSofa.glb', (7, 4.1, 0), 0, 1.15)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.6, depth=0.36, location=(7, 5.5, 0.18)); bpy.context.object.data.materials.append(TRAV)
    place('ChairDamaskPurplegold.glb', (4.6, 5.5, 0), -math.pi / 2, 1.1); place('SheenChair.glb', (9.4, 5.5, 0), math.pi / 2, 1.1)
    for (x, y) in [(1.0, 1.0), (16.8, 1.0), (1.0, 7.0), (10.5, 11.0)]:
        place('DiffuseTransmissionPlant.glb', (x, y, 0.5), random.uniform(0, 6), 3.2); box((x, y, 0.25), (0.9, 0.9, 0.5), GRANITE)
    cove = mat('cove', (1, 1, 1), 0.5, emit=(1, 0.85, 0.65), estr=12)
    box((LX / 2, LY - 0.3, LH - 0.4), (LX, 0.05, 0.05), cove); box((0.3, LY / 2, LH - 0.4), (0.05, LY, 0.05), cove); box((LX - 0.3, LY / 2, LH - 0.4), (0.05, LY, 0.05), cove)
    for x in range(2, 17, 3):
        for y in (2.5, 9.5):
            bpy.ops.object.light_add(type='SPOT', location=(x, y, LH - 0.05)); s = bpy.context.object; s.data.energy = 260; s.data.spot_size = math.radians(60); s.data.color = (1, 0.86, 0.68)
    aim((2.0, 11.2, 1.55), (14, 3.4, -4), 16)
elif SCENE == 'lounge':
    set_sun(0.5, 250, 0.0, (1, 0.6, 0.35), 0.5)
    for m in facs:
        next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.12, 0.12, 0.13, 1); litwindows(m)
    for m in bpy.data.materials:
        if m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == 'EMISSION' and tuple(round(c, 2) for c in n.inputs['Color'].default_value[:3]) == (0.62, 0.72, 0.86):
                    n.inputs['Color'].default_value = (0.35, 0.3, 0.42, 1); n.inputs['Strength'].default_value = 0.35
    box((0, 0, -0.1), (24, 16, 0.2), wood_deck())
    for (a, b, c, d) in [(-12, -8, 12, -8), (-12, 8, 12, 8), (-12, -8, -12, 8), (12, -8, 12, 8)]: balustrade(a, b, c, d)
    # pergola
    for (x, y) in [(-5, -3), (5, -3), (-5, 4), (5, 4)]: box((x, y, 1.5), (0.14, 0.14, 3.0), BLACK)
    for k in range(12): box((-5 + k * 10 / 11, 0.5, 3.0), (0.06, 7.4, 0.18), BLACK)
    box((0, -3, 3.05), (10.2, 0.14, 0.14), BLACK); box((0, 4, 3.05), (10.2, 0.14, 0.14), BLACK)
    # fire pit
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.9, depth=0.45, location=(0, 0.5, 0.22)); bpy.context.object.data.materials.append(GRANITE)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.7, depth=0.02, location=(0, 0.5, 0.455)); bpy.context.object.data.materials.append(mat('embers', (0.1, 0.05, 0.02), 0.9, emit=(1, 0.35, 0.08), estr=6))
    for k in range(9):
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.12, depth=random.uniform(0.25, 0.5), location=(random.uniform(-0.45, 0.45), 0.5 + random.uniform(-0.45, 0.45), 0.6))
        bpy.context.object.data.materials.append(mat('flame', (1, 0.5, 0.1), 0.5, emit=(1, 0.45, 0.12), estr=25))
    bpy.ops.object.light_add(type='POINT', location=(0, 0.5, 0.9)); bpy.context.object.data.energy = 500; bpy.context.object.data.color = (1, 0.5, 0.2); bpy.context.object.data.shadow_soft_size = 0.4
    place('GlamVelvetSofa.glb', (0, 2.6, 0), math.pi, 1.15); place('GlamVelvetSofa.glb', (0, -1.6, 0), 0, 1.15)
    place('SheenChair.glb', (-2.2, 0.5, 0), -math.pi / 2, 1.1); place('ChairDamaskPurplegold.glb', (2.2, 0.5, 0), math.pi / 2, 1.1)
    box((0, 0.5, 0.006), (6, 5.6, 0.012), RUG)
    # string lights between pergola beams
    bulb = mat('bulb', (1, 0.9, 0.7), 0.3, emit=(1, 0.6, 0.25), estr=10)
    for row in range(4):
        y = -2.6 + row * 2.1
        for k in range(26):
            t = k / 25; x = -5 + 10 * t; z = 2.85 - 0.35 * math.sin(math.pi * t)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.035, location=(x, y, z)); bpy.context.object.data.materials.append(bulb)
        bpy.ops.object.light_add(type='AREA', location=(0, y, 2.7)); a_ = bpy.context.object; a_.data.shape = 'RECTANGLE'; a_.data.size = 10; a_.data.size_y = 0.1; a_.data.energy = 120; a_.data.color = (1, 0.72, 0.42)
    for (x, y) in [(-10.8, -3), (9, -6), (-9, 6), (9, 6)]:
        place('DiffuseTransmissionPlant.glb', (x, y, 0.5), random.uniform(0, 6), 2.6); box((x, y, 0.25), (0.9, 0.9, 0.5), GRANITE)
    aim((-8.4, -3.6, 1.35), (0, 0.9, -6), 22)

sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 4; sc.cycles.glossy_bounces = 4; sc.cycles.transmission_bounces = 8; sc.cycles.volume_bounces = 1
try: sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
except Exception: pass
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.view_settings.exposure = float(os.environ.get('EXP', '0.0'))
sc.render.filepath = out; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 92
t = time.time(); bpy.ops.render.render(write_still=True); print('render s', round(time.time() - t, 1))
