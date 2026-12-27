"""Cinematic walk-through film from still renders (slow camera moves + cross-fades + captions).
Usage: python3 tools/film/make_film.py <renders-folder> <shots.json> <out.mp4> [--vertical]
shots.json: {"title": "...", "subtitle": "...", "shots": [{"file": "c1.png", "caption": "Arrival", "move": "in|out|left|right|up"}]}
"""
import sys, json, os, subprocess, cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

src, shots_file, out = sys.argv[1], sys.argv[2], sys.argv[3]
vertical = "--vertical" in sys.argv
cfg = json.load(open(shots_file))
W, H = (720, 1280) if vertical else (1920, 1080)
FPS, SHOT, FADE = 30, 3.0, 0.7
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SANS = "/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf"
k = W / 1920 if not vertical else 0.75

def font(path, size):
    f = ImageFont.truetype(path, int(size))
    if path == SANS:
        try: f.set_variation_by_axes([600])  # variable font: semibold, not the default thin
        except Exception: pass
    return f

def load(name):
    im = cv2.imread(os.path.join(src, name))
    h, w = im.shape[:2]
    if vertical:  # centre crop to 9:16
        cw = int(h * 9 / 16); x0 = (w - cw) // 2
        im = im[:, x0:x0 + cw]
    return cv2.resize(im, (int(W * 1.18), int(H * 1.18)), interpolation=cv2.INTER_AREA)

def move(im, t, kind):
    """t 0..1 → crop W×H window out of the 1.18× image, eased."""
    e = t * t * (3 - 2 * t)
    ih, iw = im.shape[:2]
    if kind == "in": z = 1 + 0.15 * e; cx, cy = .5, .5
    elif kind == "out": z = 1.15 - 0.15 * e; cx, cy = .5, .5
    elif kind == "left": z = 1.08; cx, cy = .58 - .16 * e, .5
    elif kind == "right": z = 1.08; cx, cy = .42 + .16 * e, .5
    else: z = 1.08; cx, cy = .5, .58 - .16 * e
    cw, ch = iw / 1.18 / z, ih / 1.18 / z
    x = np.clip(cx * iw - cw / 2, 0, iw - cw); y = np.clip(cy * ih - ch / 2, 0, ih - ch)
    M = np.float32([[W / cw, 0, -x * W / cw], [0, H / ch, -y * H / ch]])
    return cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR)

def caption_layer(text, sub=None, big=False):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    if big:
        f = font(SERIF, 112 * k if not vertical else 72); fs = font(SANS, 30 * k if not vertical else 24)
        tw = d.textlength(text, font=f)
        d.rectangle([0, 0, W, H], fill=(6, 18, 20, 90))
        d.text(((W - tw) / 2, H * .44), text, font=f, fill=(255, 255, 255, 255))
        if sub:
            sw = d.textlength(sub.upper(), font=fs)
            d.text(((W - sw) / 2, H * .44 + (150 * k if not vertical else 100)), sub.upper(), font=fs, fill=(220, 235, 236, 230))
        return layer
    # bottom-left caption over a soft shade
    shade = np.zeros((H, W), np.uint8)
    for y in range(int(H * .62), H): shade[y, :] = int(150 * max(0.0, (y - H * .62) / (H * .38)) ** 1.4)
    layer = Image.composite(Image.new("RGBA", (W, H), (0, 0, 0, 255)), Image.new("RGBA", (W, H), (0, 0, 0, 0)), Image.fromarray(shade))
    d = ImageDraw.Draw(layer)
    fs = font(SANS, 26 * k if not vertical else 22); f = font(SERIF, 76 * k if not vertical else 54)
    x0, yb = (70 * k if not vertical else 40), H - (110 * k if not vertical else 150)
    if sub: d.text((x0, yb - 44 * (k if not vertical else .8)), sub.upper(), font=fs, fill=(157, 208, 214, 255))
    d.text((x0, yb), text, font=f, fill=(255, 255, 255, 255))
    return layer

def over(frame_bgr, layer, a):
    if a <= 0: return frame_bgr
    l = np.asarray(layer).astype(np.float32); al = l[..., 3:4] / 255 * a
    rgb = l[..., :3][..., ::-1]
    return (frame_bgr * (1 - al) + rgb * al).astype(np.uint8)

ff = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                       "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
shots = cfg["shots"]
n_shot = int(SHOT * FPS); n_fade = int(FADE * FPS)
imgs = [load(s["file"]) for s in shots]
caps = [caption_layer(s["caption"], s.get("sub")) if s.get("caption") else None for s in shots]
title = caption_layer(cfg["title"], cfg.get("subtitle"), big=True)
end = caption_layer(cfg.get("end", cfg["title"]), cfg.get("endSub"), big=True)
step = n_shot - n_fade
total = step * (len(shots) - 1) + n_shot
for f in range(total):
    i = min(f // step, len(shots) - 1)
    t = (f - i * step) / n_shot
    fr = move(imgs[i], min(t, 1), shots[i].get("move", "in")).astype(np.float32)
    if caps[i] is not None:
        ca = min(1, max(0, (t - .12) / .15)) * min(1, max(0, (.78 - t) / .12))
        fr = over(fr, caps[i], ca)
    # cross-fade into the next shot
    if i + 1 < len(shots) and f - i * step >= step:
        a = (f - i * step - step) / n_fade
        nx = move(imgs[i + 1], (f - (i + 1) * step) / n_shot, shots[i + 1].get("move", "in")).astype(np.float32)
        fr = fr * (1 - a) + nx * a
    # title at the start, end card at the end, fade from/to black
    if f < n_shot: fr = over(fr, title, min(1, (n_shot - f) / (n_fade * 1.5)))
    if f > total - n_shot: fr = over(fr, end, min(1, (f - (total - n_shot)) / (n_fade * 1.5)))
    fr = fr * min(1, f / 15, (total - f) / 15)
    ff.stdin.write(np.clip(fr, 0, 255).astype(np.uint8).tobytes())
ff.stdin.close(); ff.wait()
print("done", out, total / FPS, "s")
