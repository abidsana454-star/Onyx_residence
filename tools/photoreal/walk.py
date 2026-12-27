# Camera walk film, one shot per run: python walk.py <shot> <outdir> <samples> <W> <H>
#   shot: ext (street towards the tower) | lobby | rise (camera climbs the south facade) | apt (door -> living -> window)
import sys, os, math, time
SHOT, OUTDIR, SAMPLES, W, H = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 12
if SHOT in ('ext', 'rise'):
    script, args = 'tower_real.py', [os.path.join(HERE, 'tower.glb'), '/tmp/_x.jpg', 'street', SAMPLES, W, H]
elif SHOT == 'lobby':
    script, args = 'amenities.py', ['/tmp/_x.jpg', 'lobby', SAMPLES, W, H]
else:
    script, args = 'interior.py', ['/tmp/_x.jpg', 'living', SAMPLES, W, H]
src = open(os.path.join(HERE, script)).read()
src = src.replace("t = time.time(); bpy.ops.render.render(write_still=True); print('render s', round(time.time() - t, 1))", "")
sys.argv = [script] + args
g = {'__file__': os.path.join(HERE, script), '__name__': '__main__'}
exec(compile(src, script, 'exec'), g)
bpy = g['bpy']; sc = bpy.context.scene; cam = sc.camera; cd = cam.data

def key(frame, loc, yaw=None, pitch=0.0):
    cam.location = loc; cam.keyframe_insert('location', frame=frame)
    if yaw is not None:
        cam.rotation_euler = (math.radians(90 + pitch), 0, math.radians(yaw)); cam.keyframe_insert('rotation_euler', frame=frame)

if SHOT == 'ext':      # 4 s: walk 30 m along the street axis towards the tower
    sx, sy = -58, -139; ux, uy = 0.548, 0.836; z = cam.location[2]; L = 30
    ex, ey = sx + ux * L, sy + uy * L
    cd.shift_y = 0.24
    for o in list(sc.objects):   # keep the walk clear of street trees
        if not o.name.startswith('tree') or o.location[2] < -100: continue
        px, py = o.location[0], o.location[1]
        t = max(0.0, min(L, (px - sx) * ux + (py - sy) * uy)); d = math.hypot(px - (sx + ux * t), py - (sy + uy * t))
        tx, ty = 24 - ex, -14 - ey; vx, vy = px - ex, py - ey
        ang = abs(math.atan2(tx * vy - ty * vx, tx * vx + ty * vy)); ahead = (vx * tx + vy * ty) > 0 and math.hypot(vx, vy) < math.hypot(tx, ty) * 0.8
        if d < 9 or (ahead and ang < math.radians(30)): bpy.data.objects.remove(o, do_unlink=True)
    key(1, (sx, sy, z)); key(48, (ex, ey, z + 0.3))
    n = 48
elif SHOT == 'rise':   # 6 s: close to the south facade, climbing from the entrance to the upper floors, looking up
    cd.lens = 20; cd.shift_y = 0.0
    key(1, (24.0, -52.0, 3.0), yaw=0, pitch=6); key(72, (24.0, -45.0, 74.0), yaw=0, pitch=14)
    n = 72
elif SHOT == 'lobby':  # 4 s: in through the glass, towards the ring light and reception
    cd.lens = 18
    key(1, (8.6, 0.9, 1.62), yaw=-8, pitch=2); key(48, (9.6, 6.2, 1.62), yaw=-28, pitch=3)
    n = 48
else:                  # 7 s: from the entry corridor into the living room, turning to the window view
    cd.lens = 17
    key(1, (10.9, 6.25, 1.6), yaw=90, pitch=-3)
    key(26, (8.2, 6.0, 1.6), yaw=105, pitch=-3)
    key(56, (6.2, 4.5, 1.6), yaw=128, pitch=-4)
    key(84, (5.3, 3.85, 1.58), yaw=148, pitch=-4)
    n = 84
sc.frame_start, sc.frame_end = 1, n; sc.render.fps = FPS
sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 94
for f in range(1, n + 1):
    fn = os.path.join(OUTDIR, f'{SHOT}_{f:03d}.jpg')
    if os.path.exists(fn): continue
    sc.frame_set(f); sc.render.filepath = fn
    t = time.time(); bpy.ops.render.render(write_still=True); print('frame', SHOT, f, round(time.time() - t, 1), flush=True)
print('SHOTDONE', SHOT, flush=True)
