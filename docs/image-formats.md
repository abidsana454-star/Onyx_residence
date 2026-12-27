# WebP vs AVIF for our renders (P9 week 30)

Measured with `tools/image-formats.mjs` on 6 real villa renders (PNG, ~6 MB each), resized to 1920 px wide.
Re-run any time: `cd backend && node ../tools/image-formats.mjs <folder-with-renders> 6`.

| Setting | Average size | vs original | Encode time | Quality (PSNR) |
|---|---|---|---|---|
| WebP q75 | 126 KB | −98% | 253 ms | 37.2 dB |
| **WebP q80 (chosen)** | **159 KB** | −97% | 248 ms | 38.2 dB |
| WebP q90 | 292 KB | −95% | 280 ms | 40.8 dB |
| AVIF q45 | 61 KB | −99% | 1122 ms | 36.4 dB |
| **AVIF q50 (chosen)** | **77 KB** | −99% | 1304 ms | 37.2 dB |
| AVIF q60 | 125 KB | −98% | 1503 ms | 39.3 dB |
| JPEG q82 (before) | 188 KB | −97% | 212 ms | 37.3 dB |

PSNR above ~40 dB looks like the original; 35–40 dB is fine for web previews.

**Decision**
- **AVIF q50** first (half the size of WebP at about the same quality as JPEG q82) — all current browsers support it.
- **WebP q80** as the fallback (older Safari / some in-app browsers) and for 360° panoramas (AVIF of a 4096 px
  panorama takes several seconds per picture to make).
- AVIF is ~5× slower to make → that's why sizes are made by a **background job**, not while uploading.
- Sizes: 640 (phones), 1280 (laptops), 1920 (big screens). Never larger than the original.
- For a premium client who wants razor-sharp renders: raise to WebP q90 / AVIF q60 in `backend/src/media/variants.ts`
  and press **Remake all** on *Picture sizes*.
