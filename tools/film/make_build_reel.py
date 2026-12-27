"""'Drawing → building → walk inside' reel from renders.
Usage: python3 tools/film/make_build_reel.py <renders-folder> <sketch.webp> <out.mp4> [--vertical]"""
import sys, os, subprocess, cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
src, sketch_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
V = "--vertical" in sys.argv
W, H = (1080, 1920) if V else (1920, 1080)
FPS = 30
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SANS = "/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf"

def crop916(im):
    h, w = im.shape[:2]; cw = int(h * 9 / 16); x0 = (w - cw) // 2 + int(w * 0.02)
    return im[:, x0:x0 + cw]
def prep(im, extra=1.15):
    if V: im = crop916(im)
    return cv2.resize(im, (int(W * extra), int(H * extra)), interpolation=cv2.INTER_CUBIC)
def view(im, z, cx=.5, cy=.5):
    ih, iw = im.shape[:2]; cw, ch = W / z * iw / (W * 1.15), H / z * ih / (H * 1.15)
    x = np.clip(cx * iw - cw / 2, 0, iw - cw); y = np.clip(cy * ih - ch / 2, 0, ih - ch)
    M = np.float32([[W / cw, 0, -x * W / cw], [0, H / ch, -y * H / ch]])
    return cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR).astype(np.float32)
def font(p, s):
    f = ImageFont.truetype(p, int(s))
    if p == SANS:
        try: f.set_variation_by_axes([600])
        except Exception: pass
    return f
def text_layer(title, sub, pos="top", dark=False):
    L = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
    s = 1.0 if not V else 1.25
    ft, fs = font(SERIF, 84 * s), font(SANS, 26 * s)
    col = (16, 24, 26, 255) if dark else (255, 255, 255, 255)
    subc = (40, 90, 96, 255) if dark else (157, 208, 214, 255)
    x = 80 if not V else 70
    y = (110 if not V else 220) if pos == "top" else H - (200 if not V else 380)
    if not dark:
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ds = ImageDraw.Draw(sh)
        for i in range(60): ds.text((x + 2, y + 50 * s + 2), title, font=ft, fill=(0, 0, 0, 3))
        L.alpha_composite(sh)
    lines, cur = [], ""
    for w_ in title.split():  # wrap long titles (phone)
        t2 = (cur + " " + w_).strip()
        if d.textlength(t2, font=ft) > W - 2 * x and cur: lines.append(cur); cur = w_
        else: cur = t2
    lines.append(cur)
    if pos != "top": y -= (len(lines) - 1) * 100 * s
    d.text((x, y), sub.upper(), font=fs, fill=subc)
    for i, ln in enumerate(lines): d.text((x, y + 44 * s + i * 100 * s), ln, font=ft, fill=col)
    return L
def over(fr, L, a):
    if a <= 0: return fr
    l = np.asarray(L).astype(np.float32); al = l[..., 3:4] / 255 * a
    return fr * (1 - al) + l[..., :3][..., ::-1] * al
ease = lambda t: t * t * (3 - 2 * t)
cl = lambda v: min(1.0, max(0.0, v))

render = prep(cv2.imread(os.path.join(src, "c1.png")))
sk = cv2.cvtColor(np.array(Image.open(sketch_path).convert("RGB")), cv2.COLOR_RGB2BGR)
sketch = prep(sk)
paper = np.full_like(sketch, 0) + np.array([224, 236, 240], np.uint8)
rooms = [("7.png", "The grand foyer", "Step inside"), ("A_2 - Photo.png", "Living in full light", "Ground floor"),
         ("A_8 - Photo.png", "The courtyard pool", "Heart of the home"), ("A_27 - Photo.png", "Games & bar", "Lower level")]
rooms = [(prep(cv2.imread(os.path.join(src, f))), t, s) for f, t, s in rooms]
T_draw, T_build, T_push, T_room, T_end = 2.2, 4.8, 1.6, 2.6, 2.6
L_draw = text_layer("It starts with a drawing.", "Onyx Renders", dark=True)
L_build = text_layer("Then it rises.", "From plan to place", dark=True)
L_rooms = [text_layer(t, s, pos="bottom") for _, t, s in rooms]
L_end = text_layer("Your home, before it's built.", "Onyx Renders · 3D visualisation", pos="bottom")
end_img = prep(cv2.imread(os.path.join(src, "b3.png")))

ff = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                       "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
def emit(fr): ff.stdin.write(np.clip(fr, 0, 255).astype(np.uint8).tobytes())
gy = (np.arange(H)[:, None, None] / H).astype(np.float32)
gx = (np.arange(W)[None, :, None] / W).astype(np.float32)

# 1) the drawing appears, swept in from left to right like a pen
n = int(T_draw * FPS)
for f in range(n):
    t = f / n; e = ease(cl(t / 0.8))
    s = view(sketch, 1.0); p = view(paper, 1.0)
    m = np.clip((e * 1.15 - gx) / 0.08, 0, 1)
    fr = p * (1 - m) + s * m
    fr = over(fr, L_draw, cl((t - .15) / .2)) * cl(f / 10)
    emit(fr)
# 2) the render wipes up from the street behind a glowing line
n = int(T_build * FPS)
for f in range(n):
    t = f / n; y = 1.04 - ease(t) * 1.08; z = 1.0 + 0.05 * t
    s = view(sketch, z, cy=.55); r = view(render, z, cy=.55)
    m = np.clip((gy - y) / 0.01, 0, 1)
    fr = s * (1 - m) + r * m
    glow = np.exp(-((gy - y) / 0.006) ** 2) * 255 + np.exp(-((gy - y) / 0.05) ** 2) * 60 * (gy < y)
    fr = fr + glow * np.array([0.84, 0.82, 0.62])
    fr = over(fr, L_build, cl((t - .1) / .15) * cl((.85 - t) / .1))
    emit(fr)
# 3) push in towards the door
n = int(T_push * FPS)
for f in range(n):
    t = ease(f / n); emit(view(render, 1.05 + 0.35 * t, cx=.5 if V else .43, cy=.5))
# 4) inside, room by room (cross-fades)
prev = lambda: view(render, 1.4, cx=.5 if V else .43, cy=.5)
nf, nr = int(0.6 * FPS), int(T_room * FPS)
last = prev()
for k, (im, _, _) in enumerate(rooms):
    for f in range(nr):
        t = f / nr; fr = view(im, 1.0 + 0.1 * t, cx=.5 + (0.04 if k % 2 else -0.04) * t)
        if f < nf: fr = last * (1 - f / nf) + fr * (f / nf)
        fr = over(fr, L_rooms[k], cl((t - .2) / .15) * cl((.92 - t) / .1))
        emit(fr)
    last = view(im, 1.1, cx=.5 + (0.04 if k % 2 else -0.04))
# 5) end card
n = int(T_end * FPS)
for f in range(n):
    t = f / n; fr = view(end_img, 1.1 - 0.1 * t)
    if f < nf: fr = last * (1 - f / nf) + fr * (f / nf)
    fr = over(fr * (1 - 0.35 * cl((t - .2) / .3)), L_end, cl((t - .2) / .2))
    fr = fr * cl((n - f) / 12)
    emit(fr)
ff.stdin.close(); ff.wait(); print("done", out)
