# Photoreal Onyx Tower scene: python tower_real.py <glb> <out.jpg> <shot> <samples> <W> <H>
import sys, time, math, random, os
ARGS = sys.argv[1:]; sys.argv = sys.argv[:1]
import bpy
glb, out, shot = ARGS[0], ARGS[1], ARGS[2]
samples = int(ARGS[3]); W, H = int(ARGS[4]), int(ARGS[5])
DUSK = shot.startswith('dusk')
random.seed(7)
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=glb)
sc = bpy.context.scene
for o in list(sc.objects):
    if o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o, do_unlink=True)
Vec = type(sc.objects[0].location)

def P(m):
    m.use_nodes = True
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
def mat(name, col, rough=0.5, metal=0.0, emit=None, estr=0.0):
    m = bpy.data.materials.new(name); p = P(m)
    p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if emit: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = estr
    return m
def noisy(m, scale=0.4, amt=0.12, bump=0.15):
    """add subtle colour variation + bump so flat surfaces don't look CG"""
    nt = m.node_tree; N = nt.nodes; L = nt.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    base = p.inputs['Base Color'].default_value[:]
    tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 8
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = tuple(c * (1 - amt) for c in base[:3]) + (1,)
    ramp.color_ramp.elements[1].color = tuple(min(1, c * (1 + amt)) for c in base[:3]) + (1,)
    L.new(nz.outputs['Fac'], ramp.inputs['Fac']); L.new(ramp.outputs['Color'], p.inputs['Base Color'])
    nz2 = N.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = scale * 40; L.new(tc.outputs['Object'], nz2.inputs['Vector'])
    bm = N.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = bump; L.new(nz2.outputs['Fac'], bm.inputs['Height']); L.new(bm.outputs['Normal'], p.inputs['Normal'])
    return m

# ---------- building materials ----------
def glass_mat():
    m = bpy.data.materials.new('curtain'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    p = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (0.10, 0.13, 0.15, 1); p.inputs['Roughness'].default_value = 0.02
    p.inputs['Transmission Weight'].default_value = 0.3; p.inputs['Specular IOR Level'].default_value = 0.8; p.inputs['IOR'].default_value = 1.52
    f = N.new('ShaderNodeBsdfPrincipled'); f.inputs['Base Color'].default_value = (0.22, 0.21, 0.2, 1)
    f.inputs['Metallic'].default_value = 1.0; f.inputs['Roughness'].default_value = 0.4
    geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
    def line(sock, period, width):
        d = N.new('ShaderNodeMath'); d.operation = 'PINGPONG'; d.inputs[1].default_value = period / 2
        L.new(sock, d.inputs[0]); c = N.new('ShaderNodeMath'); c.operation = 'LESS_THAN'; c.inputs[1].default_value = width
        L.new(d.outputs[0], c.inputs[0]); return c.outputs[0]
    a = line(sep.outputs['X'], 1.6, 0.04); b = line(sep.outputs['Y'], 1.6, 0.04); c = line(sep.outputs['Z'], 3.1, 0.10)
    m1 = N.new('ShaderNodeMath'); m1.operation = 'MAXIMUM'; L.new(a, m1.inputs[0]); L.new(b, m1.inputs[1])
    m2 = N.new('ShaderNodeMath'); m2.operation = 'MAXIMUM'; L.new(m1.outputs[0], m2.inputs[0]); L.new(c, m2.inputs[1])
    # slight per-panel tint variation = real glass never perfectly flat
    vor = N.new('ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = 0.6; L.new(geo.outputs['Position'], vor.inputs['Vector'])
    rr = N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.0; rr.inputs['To Max'].default_value = 0.06
    L.new(vor.outputs['Distance'], rr.inputs['Value']); L.new(rr.outputs['Result'], p.inputs['Roughness'])
    mix = N.new('ShaderNodeMixShader'); out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    L.new(m2.outputs[0], mix.inputs[0]); L.new(p.outputs[0], mix.inputs[1]); L.new(f.outputs[0], mix.inputs[2]); L.new(mix.outputs[0], out.inputs[0])
    return m
GLASS = glass_mat()
STONE = noisy(mat('stone', (0.70, 0.66, 0.60), 0.55), 0.3, 0.08, 0.1)
GRANITE = noisy(mat('granite', (0.06, 0.06, 0.065), 0.3), 2, 0.3, 0.05)
for o in sc.objects:
    if o.type != 'MESH': continue
    nm = o.active_material.name if o.active_material else ''
    if (max(o.dimensions) > 40 and min(o.dimensions) > 5 and len(o.data.polygons) < 600) or nm == '[Color M02]':
        o.data.materials.clear(); o.data.materials.append(GLASS)
    elif 'Granite' in nm:
        o.data.materials.clear(); o.data.materials.append(GRANITE)
    elif not nm or 'Concrete' in nm:
        o.data.materials.clear(); o.data.materials.append(STONE)

# ---------- interior life: lit ceilings + blinds behind glass ----------
warm = mat('ceil', (0.9, 0.85, 0.75), 0.8, emit=(1.0, 0.62, 0.32), estr=(2.2 if DUSK else 0.8))
dark = mat('ceil_off', (0.25, 0.24, 0.22), 0.8)
TOWER = (13.0, 38.0, -24.0, -4.0)   # x0,x1,y0,y1 inside the curtain wall
z = 22.2
while z < 84:
    for i in range(4):
        for j in range(2):
            x0 = TOWER[0] + (TOWER[1] - TOWER[0]) * i / 4; y0 = TOWER[2] + (TOWER[3] - TOWER[2]) * j / 2
            bpy.ops.mesh.primitive_plane_add(size=1, location=(x0 + (TOWER[1] - TOWER[0]) / 8, y0 + (TOWER[3] - TOWER[2]) / 4, z + 2.85))
            pl = bpy.context.object; pl.scale = ((TOWER[1] - TOWER[0]) / 4 - 0.3, (TOWER[3] - TOWER[2]) / 2 - 0.3, 1); pl.rotation_euler = (math.pi, 0, 0)
            pl.data.materials.append(warm if random.random() < (0.55 if DUSK else 0.35) else dark)
    z += 3.1

# ---------- site: ground, roads, plaza, grass ----------
def box(loc, size, m, name='box'):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); b = bpy.context.object; b.scale = size; b.name = name; b.data.materials.append(m); return b
G0 = -2.0
asphalt = noisy(mat('asphalt', (0.045, 0.045, 0.048), 0.85), 3, 0.25, 0.4)
paving = noisy(mat('paving', (0.42, 0.40, 0.37), 0.6), 1.5, 0.12, 0.2)
grass = noisy(mat('grass', (0.06, 0.12, 0.03), 0.9), 0.8, 0.35, 0.6)
curb = mat('curb', (0.5, 0.49, 0.47), 0.6)
line_m = mat('line', (0.8, 0.8, 0.75), 0.6)
box((28, -18, G0 - 0.5), (1400, 1400, 1), grass, 'ground')
box((28, -18, G0 + 0.01), (130, 110, 0.04), paving, 'plaza')
for (cx, cy, sx, sy) in [(28, -88, 1400, 22), (28, 52, 1400, 22), (-50, -18, 22, 1400), (110, -18, 22, 1400)]:
    box((cx, cy, G0 + 0.02), (sx, sy, 0.04), asphalt, 'road')
    horiz = sx > sy
    for k in range(-60, 61):  # dashed centre line
        if horiz: box((cx + k * 9, cy, G0 + 0.045), (4.5, 0.18, 0.01), line_m)
        else: box((cx, cy + k * 9, G0 + 0.045), (0.18, 4.5, 0.01), line_m)
    for s in (-1, 1):  # curbs + sidewalks
        if horiz:
            box((cx, cy + s * 11.2, G0 + 0.08), (sx, 0.4, 0.16), curb); box((cx, cy + s * 14, G0 + 0.06), (sx, 5.2, 0.12), paving)
        else:
            box((cx + s * 11.2, cy, G0 + 0.08), (0.4, sy, 0.16), curb); box((cx + s * 14, cy, G0 + 0.06), (5.2, sy, 0.12), paving)

# ---------- trees ----------
bark = mat('bark', (0.07, 0.05, 0.04), 0.9)
leaf = bpy.data.materials.new('leaf'); lp = P(leaf)
lp.inputs['Base Color'].default_value = (0.05, 0.11, 0.025, 1); lp.inputs['Roughness'].default_value = 0.7
lp.inputs['Subsurface Weight'].default_value = 0.2; lp.inputs['Subsurface Radius'].default_value = (0.3, 0.6, 0.1)
noisy(leaf, 1.5, 0.45, 0.0)
def make_tree_proto(seed):
    import bmesh
    random.seed(seed)
    me = bpy.data.meshes.new('tree%d' % seed); bm = bmesh.new()
    def cyl(p0, p1, r0, r1, seg=7):
        p0 = Vec(p0); p1 = Vec(p1); ax = (p1 - p0); q = ax.to_track_quat('Z', 'Y'); ring0 = []; ring1 = []
        for i in range(seg):
            a_ = 2 * math.pi * i / seg; v = Vec((math.cos(a_), math.sin(a_), 0)); v.rotate(q)
            ring0.append(bm.verts.new(p0 + v * r0)); ring1.append(bm.verts.new(p1 + v * r1))
        for i in range(seg):
            bm.faces.new((ring0[i], ring0[(i + 1) % seg], ring1[(i + 1) % seg], ring1[i])).material_index = 0
    H = random.uniform(4.0, 5.0); cyl((0, 0, 0), (0, 0, H), 0.24, 0.14)
    centers = []
    for k in range(6):
        a_ = random.uniform(0, 6.3); el = random.uniform(0.4, 0.9); L_ = random.uniform(2.0, 3.2)
        p0 = (0, 0, H * random.uniform(0.65, 0.95)); p1 = (math.cos(a_) * L_ * math.cos(el), math.sin(a_) * L_ * math.cos(el), p0[2] + L_ * math.sin(el))
        cyl(p0, p1, 0.1, 0.04, 5); centers.append(Vec(p1))
    centers.append(Vec((0, 0, H + 1.6)))
    # leaf cards clustered around branch tips
    for c in centers:
        for n in range(900):
            d = Vec((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 0.8)))
            d = d.normalized() * (random.random() ** 0.5) * random.uniform(1.4, 2.2)
            p = c + d; s_ = random.uniform(0.09, 0.16)
            u = Vec((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1))).normalized() * s_
            w = u.cross(Vec((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1)))).normalized() * s_ * 0.7
            f = bm.faces.new((bm.verts.new(p - u), bm.verts.new(p + w), bm.verts.new(p + u), bm.verts.new(p - w)))
            f.material_index = 1
    bm.to_mesh(me); bm.free()
    me.materials.append(bark); me.materials.append(leaf)
    o = bpy.data.objects.new('treeproto', me); sc.collection.objects.link(o); o.location = (0, 0, -500); return o
protos = [make_tree_proto(s) for s in range(3)]
random.seed(11)
CAMXY = {'street': (-58, -139), 'plaza': (60, -78), 'aerial': None}[shot.replace('dusk_','')]
CAMXY = None
def tree(x, y, s=1.0):
    if CAMXY:
        cx_, cy_ = CAMXY; tx, ty = 24 - cx_, -14 - cy_; px, py = x - cx_, y - cy_
        dt = math.hypot(tx, ty); dp = math.hypot(px, py)
        ang = abs(math.atan2(tx * py - ty * px, tx * px + ty * py))
        if dp < dt * 0.85 and ang < math.radians(16): return
    pr = random.choice(protos); t = bpy.data.objects.new('tree', pr.data); sc.collection.objects.link(t)
    t.location = (x, y, G0); t.scale = (s, s, s * random.uniform(0.9, 1.15)); t.rotation_euler = (0, 0, random.uniform(0, 6.3))
for k in range(-12, 13):   # street trees along sidewalks
    for (yy) in (-102, -74, 38, 66):
        tree(28 + k * 11 + random.uniform(-1, 1), yy, random.uniform(0.85, 1.15))
    for xx in (-64, -36, 96, 124):
        tree(xx, -18 + k * 11 + random.uniform(-1, 1), random.uniform(0.85, 1.15))
for (x, y) in [(-8, -44), (66, -44), (-8, 8), (66, 8), (64, -20), (-8, -18)]:  # plaza trees
    tree(x, y, 1.2)
# planters on plaza
for (x, y) in [(-6, -40), (64, -40), (-6, 6), (64, 6)]:
    box((x, y, G0 + 0.3), (3.4, 3.4, 0.6), GRANITE)

# ---------- neighbour buildings (context) ----------
facade = []
for k, (col, rough) in enumerate([((0.55, 0.52, 0.48), 0.6), ((0.35, 0.33, 0.31), 0.5), ((0.62, 0.6, 0.57), 0.55)]):
    m = bpy.data.materials.new('nb%d' % k); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links
    p = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); p.inputs['Roughness'].default_value = rough
    br = N.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 1.0; br.offset = 0.0
    br.inputs['Color1'].default_value = (0.04, 0.05, 0.06, 1); br.inputs['Color2'].default_value = (0.05, 0.06, 0.07, 1)
    br.inputs['Mortar'].default_value = (*col, 1); br.inputs['Mortar Size'].default_value = 0.35
    br.inputs['Brick Width'].default_value = 2.6; br.inputs['Row Height'].default_value = 3.2
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (math.pi / 2, 0, 0)
    L.new(tc.outputs['Object'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], br.inputs['Vector'])
    L.new(br.outputs['Color'], p.inputs['Base Color'])
    rm = N.new('ShaderNodeMath'); rm.operation = 'MULTIPLY_ADD'; rm.inputs[1].default_value = rough - 0.1; rm.inputs[2].default_value = 0.1
    L.new(br.outputs['Fac'], rm.inputs[0]); L.new(rm.outputs[0], p.inputs['Roughness'])
    facade.append(m)
random.seed(5)
for ring in range(2):
    for k in range(26 + ring * 10):
        a = 2 * math.pi * k / (26 + ring * 10) + random.uniform(-0.05, 0.05)
        r = (150 if ring == 0 else 260) + random.uniform(-15, 25)
        x = 28 + math.cos(a) * r; y = -18 + math.sin(a) * r
        # keep the camera's street view open (south-west sector)
        if shot.endswith('street') and -2.6 < a - 2 * math.pi < -1.9: continue
        h = random.choice([12, 18, 24, 30, 42, 55]) * (1.4 if ring else 1)
        box((x, y, G0 + h / 2), (random.uniform(18, 34), random.uniform(18, 34), h), random.choice(facade), 'nb').rotation_euler = (0, 0, a)

# ---------- lighting ----------
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
nt = world.node_tree; N = nt.nodes; L = nt.links; N.clear()
env = N.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load('/home/claude/real/dl/potsdamer_platz_1k.hdr')
mapn = N.new('ShaderNodeMapping'); tcw = N.new('ShaderNodeTexCoord'); mapn.inputs['Rotation'].default_value = (0, 0, math.radians(40))
L.new(tcw.outputs['Generated'], mapn.inputs['Vector']); L.new(mapn.outputs['Vector'], env.inputs['Vector'])
bg_env = N.new('ShaderNodeBackground'); bg_env.inputs['Strength'].default_value = (0.08 if DUSK else 1.1); L.new(env.outputs['Color'], bg_env.inputs['Color'])
sky = N.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'
sky.sun_elevation = math.radians(1.5 if DUSK else 30); sky.sun_rotation = math.radians(250 if DUSK else 215)
try: sky.sun_disc = False
except Exception: pass
bg_sky = N.new('ShaderNodeBackground'); bg_sky.inputs['Strength'].default_value = (0.18 if DUSK else 0.22); cl_n = N.new('ShaderNodeTexNoise'); cl_n.inputs['Scale'].default_value = 2.2; cl_n.inputs['Detail'].default_value = 10; cl_n.inputs['Roughness'].default_value = 0.6
cl_m = N.new('ShaderNodeMapping'); cl_m.inputs['Scale'].default_value = (1, 1, 5)
L.new(tcw.outputs['Generated'], cl_m.inputs['Vector']); L.new(cl_m.outputs['Vector'], cl_n.inputs['Vector'])
cl_r = N.new('ShaderNodeValToRGB'); cl_r.color_ramp.elements[0].position = 0.52; cl_r.color_ramp.elements[1].position = 0.72
L.new(cl_n.outputs['Fac'], cl_r.inputs['Fac'])
sepz = N.new('ShaderNodeSeparateXYZ'); L.new(tcw.outputs['Generated'], sepz.inputs[0])
hz = N.new('ShaderNodeMapRange'); hz.inputs['From Min'].default_value = 0.0; hz.inputs['From Max'].default_value = 0.25; L.new(sepz.outputs['Z'], hz.inputs['Value'])
cm = N.new('ShaderNodeMath'); cm.operation = 'MULTIPLY'; L.new(cl_r.outputs['Color'], cm.inputs[0]); L.new(hz.outputs['Result'], cm.inputs[1])
cmix = N.new('ShaderNodeMix'); cmix.data_type = 'RGBA'; L.new(cm.outputs[0], cmix.inputs['Factor']); L.new(sky.outputs['Color'], cmix.inputs['A'])
cmix.inputs['B'].default_value = ((9, 8.8, 8.5, 1) if not DUSK else (2.5, 1.2, 0.8, 1))
L.new(cmix.outputs['Result'], bg_sky.inputs['Color'])
lpth = N.new('ShaderNodeLightPath'); mix = N.new('ShaderNodeMixShader'); outw = N.new('ShaderNodeOutputWorld')
L.new(lpth.outputs['Is Camera Ray'], mix.inputs[0]); L.new(bg_env.outputs[0], mix.inputs[1]); L.new(bg_sky.outputs[0], mix.inputs[2]); L.new(mix.outputs[0], outw.inputs[0])
if not DUSK:
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(58), 0, math.radians(-50)))
    sun = bpy.context.object; sun.data.energy = 7.0; sun.data.angle = math.radians(0.8); sun.data.color = (1.0, 0.96, 0.9)
else:
    # street lamps glow at dusk
    lampm = mat('lamp', (1, 0.8, 0.5), 0.5, emit=(1, 0.75, 0.45), estr=40)
    pole = mat('pole', (0.08, 0.08, 0.09), 0.4, 0.8)
    for k in range(-10, 11):
        for yy in (-77, 41):
            box((28 + k * 14, yy, G0 + 3.5), (0.15, 0.15, 7), pole); box((28 + k * 14, yy, G0 + 7), (0.5, 0.9, 0.12), lampm)
            bpy.ops.object.light_add(type='POINT', location=(28 + k * 14, yy, G0 + 6.6)); pl = bpy.context.object; pl.data.energy = 1500; pl.data.color = (1, 0.75, 0.45); pl.data.shadow_soft_size = 0.3
    for o in sc.objects:   # podium uplights
        pass
    for k in range(9):
        bpy.ops.object.light_add(type='SPOT', location=(4 + k * 6.5, -38.5, G0 + 0.3), rotation=(math.radians(-10), 0, 0))
        s_ = bpy.context.object; s_.data.energy = 1500; s_.data.spot_size = math.radians(30); s_.data.color = (1, 0.82, 0.6)

# ---------- camera ----------
cd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
CAMS = {
    'street': ((-58, -139, G0 + 1.6), (24, -14), 20, 0.2),
    'aerial': ((-120, -190, 120), (30, -15), 35, 0.0),
    'plaza':  ((60, -78, G0 + 1.7), (22, -15), 16, 0.30),
}
key = shot.replace('dusk_', '')
loc, tgt, lens, shift = CAMS[key]
cam.location = loc; cd.lens = lens; cd.sensor_width = 36; cd.clip_end = 3000
dx, dy = tgt[0] - loc[0], tgt[1] - loc[1]
if key == 'aerial':
    d = Vec((tgt[0], tgt[1], 35)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
else:  # architectural: level camera, vertical shift keeps verticals straight
    cam.rotation_euler = (math.radians(90), 0, math.atan2(dy, dx) - math.pi / 2); cd.shift_y = shift
    cd.shift_x = float(os.environ.get('SHIFTX', '0'))
cd.dof.use_dof = False

# ---------- render ----------
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; sc.cycles.transmission_bounces = 4; sc.cycles.glossy_bounces = 3
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.view_settings.exposure = float(os.environ.get('EXP', '-1.0' if not DUSK else '0.3'))
sc.render.filepath = out; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 92
t = time.time(); bpy.ops.render.render(write_still=True); print('render s', round(time.time() - t, 1))
