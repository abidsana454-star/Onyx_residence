"""Make the sketch + night versions of a render for the start-page scroll story.
Usage:  python3 tools/story/make_story.py <render.jpg> <out-folder>
Writes sketch.webp, night.webp and -960 phone versions. (If Onyx Renders gives a real night render, use that instead of night.webp.)"""
import sys, os, cv2, numpy as np
from PIL import Image
src = cv2.imread(sys.argv[1]); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
h, w = src.shape[:2]
f = src.astype(np.float32) / 255

# 1) architect sketch: pencil lines on warm paper + light blueprint grid
g = cv2.cvtColor(src, cv2.COLOR_BGR2GRAY)
blur = cv2.GaussianBlur(g, (0, 0), 1.2)
edges = cv2.Canny(blur, 40, 110)
edges = cv2.dilate(edges, np.ones((2, 2), np.uint8))
lines = cv2.GaussianBlur(edges.astype(np.float32) / 255, (0, 0), 0.6)
dodge = cv2.divide(g, 255 - cv2.GaussianBlur(255 - g, (0, 0), 12), scale=256).astype(np.float32) / 255
paper = np.ones((h, w, 3), np.float32) * np.array([0.90, 0.94, 0.95])  # BGR warm paper
shade = np.clip(dodge, 0, 1)[..., None] * 0.35 + 0.65
ink = np.array([0.35, 0.25, 0.15])  # BGR dark slate-blue ink
sk = paper * shade
sk = sk * (1 - lines[..., None] * 0.85) + ink * lines[..., None] * 0.85
for x in range(0, w, 40): sk[:, x] = sk[:, x] * 0.93
for y in range(0, h, 40): sk[y, :] = sk[y, :] * 0.93
cv2.imwrite(os.path.join(out, 'sketch.jpg'), np.clip(sk * 255, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 85])

# 2) night: dark blue everywhere, warm lit windows + car lights glow
hsv = cv2.cvtColor(src, cv2.COLOR_BGR2HSV).astype(np.float32)
lum = hsv[..., 2] / 255
warm = ((hsv[..., 0] < 32) | (hsv[..., 0] > 165)).astype(np.float32) * (hsv[..., 1] > 40)
lit = np.clip((lum - 0.55) / 0.3, 0, 1) * warm
low = (np.arange(h)[:, None] > h * 0.72).astype(np.float32)
lit = np.maximum(lit, np.clip((lum - 0.8) / 0.15, 0, 1) * low)
lit = lit * (1 - np.clip((hsv[..., 1] < 70) * (np.arange(h)[:, None] < h * 0.72), 0, 1))
lit = cv2.GaussianBlur(lit, (0, 0), 1.0)
night = f * np.array([1.0, 0.55, 0.38]) * 0.32  # cold, dark (BGR)
yy = np.linspace(0, 1, h)[:, None, None]
night = night * 0.85 + np.array([0.20, 0.08, 0.04]) * (1 - yy) * 0.45  # deep blue sky at the top
glowc = f * np.array([0.85, 1.05, 1.35])
night = night * (1 - lit[..., None]) + glowc * lit[..., None]
bloom = cv2.GaussianBlur(lit, (0, 0), 14)[..., None] * np.array([0.25, 0.55, 0.9]) * 0.55
night = np.clip(night + bloom, 0, 1)
cv2.imwrite(os.path.join(out, 'night.jpg'), (night * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 85])
for n in ("sketch", "night"):
    im = Image.open(os.path.join(out, n + ".jpg"))
    im.save(os.path.join(out, n + ".webp"), quality=82)
    im.resize((960, round(960 * im.height / im.width))).save(os.path.join(out, n + "-960.webp"), quality=80)
    os.remove(os.path.join(out, n + ".jpg"))
print("done", w, h, "→", out)
