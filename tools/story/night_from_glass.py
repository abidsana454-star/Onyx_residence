"""Night version of a render whose windows are blue glass: the glass bands are marked by hand (polys, in 438-px-wide picture coordinates) and lit warm.
Usage: python3 tools/story/night_from_glass.py <render.jpg> <night.jpg>"""
import cv2, numpy as np, sys
src = cv2.imread(sys.argv[1]); h, w = src.shape[:2]; k = w / 438
f = src.astype(np.float32) / 255
hsv = cv2.cvtColor(src, cv2.COLOR_BGR2HSV).astype(np.float32)
v = hsv[..., 2] / 255
yy = (np.mgrid[0:h, 0:w][0] / h)
polys = [
 [(208,155),(292,155),(290,196),(210,194)],
 [(228,268),(300,226),(316,234),(316,246),(244,288),(228,288)],
 [(214,282),(336,280),(336,318),(212,318)],
 [(200,336),(342,334),(340,362),(198,362)],
 [(232,382),(352,384),(350,408),(234,408)],
 [(205,424),(325,424),(325,456),(205,456)],
]
m = np.zeros((h, w), np.float32)
for p in polys: cv2.fillPoly(m, [(np.array(p) * k).astype(np.int32)], 1.0)
m = cv2.GaussianBlur(m, (0, 0), 2 * k)
glass = m * np.clip((0.88 - v) / 0.2, 0, 1)                      # keep the white slab edges dark
night = f * np.array([1.0, 0.62, 0.45]) * 0.28
# building silhouette (GrabCut from a rough outline), so the sky can be repainted as night sky
small = cv2.resize(src, (438, round(h / k)))
gc = np.full(small.shape[:2], cv2.GC_BGD, np.uint8)
cv2.fillPoly(gc, [np.array([(205,75),(300,75),(345,200),(350,290),(380,440),(105,465),(115,300),(160,300),(160,175)], np.int32)], cv2.GC_PR_FGD)
cv2.fillPoly(gc, [np.array([(225,100),(280,100),(300,200),(320,300),(340,430),(150,440),(180,320),(200,200)], np.int32)], cv2.GC_FGD)
cv2.grabCut(small, gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
bld = cv2.resize(((gc == 1) | (gc == 3)).astype(np.float32), (w, h))
bld = cv2.GaussianBlur(bld, (0, 0), 1.5 * k)
sky = (1 - bld) * np.clip((0.74 - yy) / 0.06, 0, 1)
skycol = np.array([0.24, 0.10, 0.04])[None, None] * (1 - yy[..., None]) + np.array([0.36, 0.22, 0.14])[None, None] * yy[..., None]
night = night * (1 - sky[..., None]) + skycol * 0.62 * sky[..., None]
white = np.clip((v - 0.5) / 0.2, 0, 1) * (hsv[..., 1] < 45) * bld
night += f * np.array([0.6, 0.72, 0.85]) * 0.22 * white[..., None]   # moonlit white facade
g = cv2.cvtColor(src, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
inner = (0.5 + 0.6 * g[..., None]) * np.array([0.42, 0.74, 1.0])     # warm interiors, mullions kept
night = night * (1 - glass[..., None]) + inner * glass[..., None]
night += cv2.GaussianBlur(glass, (0, 0), 9 * k)[..., None] * np.array([0.15, 0.38, 0.7]) * 0.35
# warm light spilling on the white slab under each glass band
spill = cv2.GaussianBlur(np.roll(m, int(10 * k), axis=0), (0, 0), 8 * k) * white
night += f * np.array([0.25, 0.5, 0.85]) * 0.5 * spill[..., None]
# path lights
gl = np.clip((v - 0.75) / 0.2, 0, 1) * (yy > 0.74)
night += f * np.array([0.3, 0.55, 0.85]) * 0.45 * cv2.GaussianBlur(gl, (0, 0), 2)[..., None]
cv2.imwrite(sys.argv[2], (np.clip(night, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 86])
