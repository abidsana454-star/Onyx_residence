# Pencil sketch draws itself, then turns into the real render. python sketch_video.py <render.jpg> <out.mp4>
import sys, subprocess, numpy as np, cv2
src, out = sys.argv[1], sys.argv[2]
W, H, FPS = 1600, 900, 30
img = cv2.resize(cv2.imread(src), (W, H), interpolation=cv2.INTER_AREA)
gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
# shading: colour-dodge pencil
inv = 255 - gray
blur = cv2.GaussianBlur(inv, (0, 0), 9)
dodge = cv2.divide(gray, 255 - blur, scale=256)
shade = np.clip(dodge.astype(np.float32), 0, 255)
shade = 255 - (255 - shade) * 1.25
# strong outlines
edges = cv2.Canny(cv2.GaussianBlur(gray, (3, 3), 0), 60, 150)
edges = cv2.dilate(edges, np.ones((2, 2), np.uint8))
lines = 255 - edges.astype(np.float32) * 0.85
# paper
rng = np.random.default_rng(3)
paper = 246 + rng.normal(0, 3.2, (H, W)).astype(np.float32)
paper = cv2.GaussianBlur(paper, (0, 0), 0.8)
grain = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), 1.2)
# reveal fields (0..1): where each layer appears first
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
noise = cv2.GaussianBlur(rng.random((H // 8, W // 8)).astype(np.float32), (0, 0), 2.5)
noise = cv2.resize(noise, (W, H)); noise = (noise - noise.min()) / (noise.max() - noise.min())
sweep = (xx / W) * 0.75 + (1 - yy / H) * 0.25           # draws left -> right, bottom -> top
f_lines = np.clip(sweep * 0.8 + noise * 0.2, 0, 1)
f_shade = np.clip(sweep * 0.6 + noise * 0.4, 0, 1)
radial = np.sqrt(((xx - W * 0.62) / W) ** 2 + ((yy - H * 0.45) / H) ** 2); radial /= radial.max()
f_colour = np.clip(radial * 0.65 + noise * 0.35, 0, 1)   # colour blooms out from the tower
imgf = img.astype(np.float32)
def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
N = FPS * 10
for i in range(N):
    t = i / FPS
    a_l = smooth((t / 2.6 - f_lines) / 0.12)            # outlines: 0 - 2.6 s
    a_s = smooth(((t - 1.2) / 2.6 - f_shade) / 0.2)     # shading: 1.2 - 3.8 s
    pencil = paper.copy()
    pencil = pencil * (1 - a_s) + np.minimum(pencil, shade + grain * 6) * a_s
    pencil = np.minimum(pencil, 255 - (255 - lines) * a_l)
    pc = np.repeat(pencil[:, :, None], 3, 2)
    a_c = smooth(((t - 5.0) / 3.2 - f_colour) / 0.15)   # colour: 5 - 8.2 s
    frame = pc * (1 - a_c[:, :, None]) + imgf * a_c[:, :, None]
    # slow push-in over the whole film
    z = 1.0 + 0.05 * (i / N)
    M = cv2.getRotationMatrix2D((W * 0.6, H * 0.5), 0, z)
    frame = cv2.warpAffine(np.clip(frame, 0, 255).astype(np.uint8), M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    p.stdin.write(frame.tobytes())
p.stdin.close(); p.wait()
cv2.imwrite(out.replace('.mp4', '-sketch.jpg'), np.clip(np.minimum(paper, np.minimum(shade + grain * 6, lines)), 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 85])
print('ok')
