# Architect-style line drawing from a render: ink lines + light hatching on warm paper. python lines.py in.jpg out.webp
import sys, cv2, numpy as np
src, out = sys.argv[1], sys.argv[2]
img = cv2.imread(src); h, w = img.shape[:2]
s = 1600 / max(h, w); img = cv2.resize(img, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA); h, w = img.shape[:2]
g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
sm = cv2.bilateralFilter(g, 9, 40, 9)
v = np.median(sm); edges = cv2.Canny(sm, int(max(0, 0.55 * v)), int(min(255, 1.25 * v)), L2gradient=True)
# drop specks (foliage noise): keep connected pieces longer than ~18 px
n, lab, stats, _ = cv2.connectedComponentsWithStats(edges, 8)
keep = np.zeros(n, bool); keep[1:] = (stats[1:, cv2.CC_STAT_WIDTH] + stats[1:, cv2.CC_STAT_HEIGHT]) > 18
edges = (keep[lab] * 255).astype(np.uint8); edges[:6, :] = 0; edges[-6:, :] = 0; edges[:, :6] = 0; edges[:, -6:] = 0
edges = cv2.dilate(edges, np.ones((2, 2), np.uint8))
ink = np.clip(cv2.GaussianBlur(edges.astype(np.float32) / 255, (0, 0), 0.7) * 1.6, 0, 1)
# soft shading from the render (pencil dodge), very light
inv = 255 - g; blur = cv2.GaussianBlur(inv, (0, 0), 12)
dodge = cv2.divide(g, 255 - blur, scale=256).astype(np.float32) / 255
shade = np.clip(1 - dodge, 0, 1) * 0.9
rng = np.random.default_rng(1)
paper = np.full((h, w), 0.965, np.float32) + rng.normal(0, 0.006, (h, w)).astype(np.float32)
# faint drafting grid
grid = np.zeros((h, w), np.float32); step = 40
grid[::step, :] = 0.05; grid[:, ::step] = 0.05
val = np.clip(paper - grid * 0.5 - shade * 0.55 - ink * 0.95, 0, 1)
# tint: ink in Onyx dark teal, paper warm white
teal = np.array([53, 48, 14], np.float32) / 255  # BGR of #0e3035
paperc = np.array([240, 245, 247], np.float32) / 255
t = (1 - val)[..., None]
outimg = paperc * (1 - t) + teal * t
cv2.imwrite(out, (outimg * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
print(out, w, h)
