"""
Onyx Renders mask pipeline (roadmap P3, days 67-72).

Input : a render folder from tools/render-frames (frame_###.png beauty frames with alpha,
        id_###.png ID frames, meta.json).  Real D5/V-Ray renders work too: put your beauty
        frames + ID passes in the same naming scheme.
Output: <out>/<size>/<i>.webp  (responsive frames: 640 / 1280 / 1920 px wide)
        <out>/masks.json       (one entry per frame: clickable polygons per floor, in % of the image)
        <out>/colormap.json    (ID colour -> floor, for the 3D team)

ID encoding: red channel = (floor index + 1) * idStep, blue = 255, black = background.

Usage:  python3 tools/masks/build_masks.py <renderDir> <outDir> [--sizes 640,1280,1920] [--quality 82] [--bg night|onyx|dusk|morning] [--horizon 0.6] [--largest]
Needs : numpy, pillow, opencv-python  (pip install numpy pillow opencv-python)
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def sky(w: int, h: int) -> Image.Image:
    """Navy evening sky with a soft horizon glow (matches the Onyx Renders dark theme)."""
    y = np.linspace(0, 1, h)[:, None]
    top = np.array([7, 13, 28], float)
    mid = np.array([22, 38, 74], float)
    low = np.array([44, 58, 88], float)
    t1 = np.clip(y / 0.55, 0, 1)
    t2 = np.clip((y - 0.55) / 0.45, 0, 1)
    col = top * (1 - t1) + mid * t1
    col = col * (1 - t2) + low * t2
    img = np.repeat(col[:, None, :], w, axis=1)
    # warm glow behind the building
    xx, yy = np.meshgrid(np.linspace(-1, 1, w), np.linspace(-1, 1, h))
    glow = np.exp(-((xx * 1.1) ** 2 + ((yy - 0.15) * 1.8) ** 2) * 2.2)[..., None]
    img = img + glow * np.array([60, 45, 30]) * 0.55
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")


def landscape(w: int, h: int, seed: int = 7, horizon: float = 0.6) -> Image.Image:
    """Dusk landscape: deep navy sky -> warm amber horizon, sun glow, faint stars, three layers of hills."""
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, h)[:, None]
    k = horizon / 0.6  # stops are designed for a horizon at 60 % height; scale to the requested one
    stops = [(0.0, (6, 11, 26)), (0.28 * k, (18, 32, 66)), (0.46 * k, (64, 70, 104)), (0.56 * k, (196, 130, 92)), (0.62 * k, (236, 176, 116)), (min(0.99, 0.62 * k + 0.25), (34, 50, 36)), (1.0, (26, 38, 28))]
    img = np.zeros((h, 1, 3))
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        m = (y >= a) & (y <= b)
        t = np.clip((y - a) / max(b - a, 1e-6), 0, 1)
        img = np.where(m[..., None], (np.array(ca) * (1 - t) + np.array(cb) * t)[..., None, :].reshape(h, 1, 3) if False else (np.array(ca)[None, None, :] * (1 - t[..., None]) + np.array(cb)[None, None, :] * t[..., None]), img)
    img = np.repeat(img, w, axis=1)
    xx, yy = np.meshgrid(np.linspace(-1, 1, w), np.linspace(0, 1, h))
    sun = np.exp(-(((xx - 0.42) * 2.2) ** 2 + ((yy - 0.57 * k) * 7.0) ** 2))[..., None]
    img = img + sun * np.array([255, 170, 90]) * 0.55
    # stars in the upper sky
    stars = (rng.random((h, w)) > 0.9993) & (yy < 0.33 * k)
    img[stars] = img[stars] * 0.3 + np.array([230, 235, 255]) * 0.7 * (1 - yy[stars, None] / (0.33 * k))
    # hills: smooth 1-D noise from summed sines, far layers lighter / bluer (aerial perspective)
    xs = np.linspace(0, 1, w)
    def ridge(base, amp, freqs, phase):
        r = np.zeros(w)
        for k, f in enumerate(freqs):
            r += np.sin(xs * f * np.pi * 2 + phase[k]) / (k + 1)
        return base - amp * (r - r.min()) / (np.ptp(r) + 1e-6)
    layers = [(0.585 * k, 0.06 * k, (91, 92, 120)), (0.605 * k, 0.05 * k, (58, 66, 84)), (0.63 * k, 0.045 * k, (34, 48, 40))]
    for i, (base, amp, col) in enumerate(layers):
        top = ridge(base, amp, [1.3 + i, 2.7 + i * 0.6, 5.1 + i, 9.0], rng.random(4) * 6.28)
        mask = (yy >= top[None, :])[..., None]
        img = np.where(mask, img * 0.25 + np.array(col) * 0.75, img)
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")


def morning(w: int, h: int, seed: int = 11, horizon: float = 0.3) -> Image.Image:
    """Soft morning: clear blue sky -> warm pale horizon, low sun glow, light haze, misty blue-green hills, meadow."""
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, h)[:, None, None]
    hz = horizon
    def lerp(a, b, t):
        return np.array(a, float) * (1 - t) + np.array(b, float) * t
    sky_t = np.clip(y / hz, 0, 1)
    sky = lerp((78, 128, 196), (176, 206, 236), sky_t ** 0.8)
    warm = np.clip((y - hz * 0.55) / (hz * 0.45), 0, 1)
    sky = sky * (1 - warm * 0.55) + np.array((252, 232, 204), float) * warm * 0.55
    ground_t = np.clip((y - hz) / (1 - hz), 0, 1)
    land = lerp((150, 168, 140), (92, 122, 66), ground_t ** 0.6)
    img = np.where(y < hz, sky, land)
    img = np.repeat(img, w, axis=1)
    xx, yy = np.meshgrid(np.linspace(-1, 1, w), np.linspace(0, 1, h))
    sun = np.exp(-(((xx + 0.55) * 2.6) ** 2 + ((yy - hz * 0.78) * 9.0) ** 2))[..., None]
    img = img + sun * np.array([255, 238, 205]) * 0.6
    # soft clouds: blurred noise in the upper sky
    cloud = Image.fromarray((rng.random((h // 16 + 1, w // 16 + 1)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(28))
    c = (np.asarray(cloud, float) / 255.0 - 0.52).clip(0, 1) * 2.2
    c = c * np.clip(1 - yy / (hz * 0.85), 0, 1)
    img = img * (1 - c[..., None] * 0.55) + np.array([250, 250, 252]) * c[..., None] * 0.55
    xs = np.linspace(0, 1, w)
    def ridge(base, amp, freqs, phase):
        r = np.zeros(w)
        for k, f in enumerate(freqs):
            r += np.sin(xs * f * np.pi * 2 + phase[k]) / (k + 1)
        return base - amp * (r - r.min()) / (np.ptp(r) + 1e-6)
    for i, (dy, amp, col, a) in enumerate([(-0.01, 0.07, (168, 188, 204), 0.65), (0.0, 0.05, (128, 156, 150), 0.75), (0.012, 0.035, (104, 134, 96), 0.85)]):
        top = ridge(hz + dy, amp * hz / 0.3, [1.1 + i, 2.4 + i * 0.7, 4.6 + i, 8.3], rng.random(4) * 6.28)
        m = (yy >= top[None, :]) & (yy < hz + 0.06 + i * 0.02)
        fade = np.clip(1 - (yy - top[None, :]) / 0.08, 0, 1)
        img = np.where(m[..., None], img * (1 - a * fade[..., None]) + np.array(col) * a * fade[..., None], img)
    haze = np.exp(-((yy - hz) / 0.05) ** 2)[..., None]
    img = img * (1 - haze * 0.35) + np.array([232, 236, 238]) * haze * 0.35
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")


def polygons(mask: np.ndarray, min_area: float) -> list[list[list[float]]]:
    h, w = mask.shape
    m = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    for c in contours:
        if cv2.contourArea(c) < min_area:
            continue
        eps = 0.004 * cv2.arcLength(c, True)
        a = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        if len(a) < 3:
            continue
        out.append([[round(float(x) / w * 100, 2), round(float(y) / h * 100, 2)] for x, y in a])
    return out


def onyx_sky(w: int, h: int) -> Image.Image:
    """Onyx Renders: deep onyx-teal night sky with a soft teal horizon glow (logo colour #223F45)."""
    y = np.linspace(0, 1, h)[:, None]
    top = np.array([4, 11, 12], float)
    mid = np.array([16, 44, 48], float)
    low = np.array([38, 78, 82], float)
    t1 = np.clip(y / 0.55, 0, 1)
    t2 = np.clip((y - 0.55) / 0.45, 0, 1)
    col = top * (1 - t1) + mid * t1
    col = col * (1 - t2) + low * t2
    img = np.repeat(col[:, None, :], w, axis=1)
    xx, yy = np.meshgrid(np.linspace(-1, 1, w), np.linspace(-1, 1, h))
    glow = np.exp(-((xx * 1.1) ** 2 + ((yy - 0.15) * 1.8) ** 2) * 2.2)[..., None]
    img = img + glow * np.array([52, 92, 96]) * 0.5
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")


def main() -> None:
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    args = sys.argv[3:]
    sizes = [int(s) for s in (args[args.index("--sizes") + 1] if "--sizes" in args else "640,1280,1920").split(",")]
    quality = int(args[args.index("--quality") + 1]) if "--quality" in args else 82
    bg_style = args[args.index("--bg") + 1] if "--bg" in args else "night"  # night | dusk
    horizon = float(args[args.index("--horizon") + 1]) if "--horizon" in args else 0.6
    largest = "--largest" in args  # keep only the biggest shape per floor (house, not fences / pergolas)
    meta = json.loads((src / "meta.json").read_text())
    n, floors, step = meta["frames"], meta["floors"], meta.get("idStep", 8)
    bstep = meta.get("buildStep", 40)  # green channel = building index (0 = the GLB model)
    buildings = meta.get("buildings", [{"id": 0, "floors": floors}])
    dst.mkdir(parents=True, exist_ok=True)
    for s in sizes:
        (dst / str(s)).mkdir(exist_ok=True)

    frames_out = []
    bg = None
    for i in range(n):
        beauty = Image.open(src / f"frame_{i:03d}.png").convert("RGBA")
        if bg is None or bg.size != beauty.size:
            bg = landscape(*beauty.size, horizon=horizon) if bg_style == "dusk" else morning(*beauty.size, horizon=horizon) if bg_style == "morning" else onyx_sky(*beauty.size) if bg_style == "onyx" else sky(*beauty.size)
        # soft contact shadow under everything that is not transparent
        alpha = beauty.getchannel("A")
        own_ground = np.asarray(alpha).mean() > 128
        shadow = Image.new("RGBA", beauty.size, (0, 0, 0, 0))
        # (skipped when the render has its own ground: the shadow is then already in the frame)
        shadow.putalpha(alpha.point(lambda a: int(a * (0.0 if own_ground else 0.35))).filter(ImageFilter.GaussianBlur(18)))
        comp = bg.convert("RGBA")
        comp.alpha_composite(shadow, (0, 10))
        comp.alpha_composite(beauty)
        comp = comp.convert("RGB")
        for s in sizes:
            hgt = round(comp.height * s / comp.width)
            comp.resize((s, hgt), Image.LANCZOS).save(dst / str(s) / f"{i}.webp", "WEBP", quality=quality, method=6)

        idimg = np.asarray(Image.open(src / f"id_{i:03d}.png").convert("RGB"))
        r, g, b = idimg[..., 0].astype(int), idimg[..., 1].astype(int), idimg[..., 2].astype(int)
        valid = (b > 200) & (r > 0)
        fidx = np.where(valid, np.rint(r / step).astype(int) - 1, -1)
        bidx = np.where(valid, np.rint(g / bstep).astype(int), -1)
        min_area = idimg.shape[0] * idimg.shape[1] * 0.00002
        items = []
        for bi, bd in enumerate(buildings):
            for f in range(bd["floors"]):
                polys = polygons((((fidx == f) & (bidx == bd["id"])) * 255).astype(np.uint8), min_area)
                if polys and largest and bd["id"] == 0:
                    polys = [max(polys, key=lambda p: cv2.contourArea(np.array(p, np.float32)))]
                if polys:
                    item = {"floor": f + 1, "polys": polys}
                    if len(buildings) > 1:
                        item["b"] = bi
                    items.append(item)
        frames_out.append(items)
        print(f"\rframe {i + 1}/{n}: {len(items)} floors", end="")

    aspect = round(comp.width / comp.height, 4)
    out = {"frames": n, "floors": floors, "sizes": sizes, "aspect": aspect, "items": frames_out}
    if len(buildings) > 1:
        out["buildings"] = [{"code": bd.get("code"), "floors": bd["floors"]} for bd in buildings]  # code None = the GLB model (set in the app)
    (dst / "masks.json").write_text(json.dumps(out, separators=(",", ":")))
    (dst / "colormap.json").write_text(json.dumps({f"#{(f + 1) * step:02x}00ff": f + 1 for f in range(floors)}, indent=2))
    print(f"\nwrote {n} frames x {len(sizes)} sizes + masks.json → {dst}")


if __name__ == "__main__":
    main()
