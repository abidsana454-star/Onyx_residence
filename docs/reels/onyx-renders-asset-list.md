# Reels jaisa start page — kya bana, aur Onyx Renders se kya lena hai

## App mein ab kya bana hai (code ready)

| Cheez | Kahan | Kaise chalti hai |
|---|---|---|
| **Scroll story** — architect ka sketch → asli render neeche se upar floor-by-floor aata hai (roshni ki line ke peeche) → camera andar jata hai → din se raat, khirkiyan roshan | Start page, "Why Onyx" ke neeche | Sirf tasveerein + CSS (koi 3D library nahi), is liye halka aur har phone par chalta hai. Desktop par tasveer beech mein, sides par uska blur |
| **Har level par caption + tasveer** | `web/src/config/pilot.json` → `rise.stops` | `level`, `title`, `text`, `image` — image khaali ho to sirf text |
| **Film slot** — Onyx ki MP4 videos (time-lapse, drone, interior) | Rise ke neeche | `pilot.json` → `films.items` mein file daalo. Khaali list = section chhupa rehta hai. Video sirf screen ke qareeb aane par download hoti hai, mute loop, play/pause, sound button |

Preview: `docs/screenshots/story-desktop.mp4`, `docs/screenshots/story-phone.mp4`

> Sketch aur raat wala version abhi hum ne render se khud banaya hai (`tools/story/make_story.py`, `tools/story/night_from_glass.py`). Onyx Renders se **asli line-drawing aur asli night render** (same camera angle) mil jaye to aur behtar lagega — bas `pilot.json → rise` mein file ka naam badalna hai.

## Onyx Renders se kya lena hai

### A. 3D model (Rise section ke liye — sab se zaroori)
- Building ka **GLB** (ya FBX/OBJ — hum convert kar lenge), real scale meters mein.
- **Har floor alag object** ho, naam `Floor_00`, `Floor_01` … `Floor_33` (podium/roof alag: `Podium`, `Roof`). Isi se building floor-by-floor uthti hai.
- Materials naam ke saath: `Glass`, `Facade`, `Balcony`… (sheesha shaam ko roshan hota hai).
- Halka: 50 MB se kam, textures 2K max.

### A2. Scroll story ke liye (same camera, same size — 3 tasveerein)
- Din ka render (bara size, kam se kam 2000 px chaura — abhi wali hero tasveer sirf 438×626 hai, isliye halki si dhundli hai).
- Usi angle ka **night render** (khirkiyan roshan).
- Usi angle ka **line drawing / sketch** (CAD export ya hand sketch).

### B. Har level ki tasveer (Rise stops)
- Lobby / arrival, amenities (pool, gym), typical apartment, penthouse, rooftop / sky lounge.
- **WebP ya JPG, 1600×1000 (16:10)**, har ek 400 KB se kam.
- Din wali — aur agar ho sake shaam/raat wali bhi.

### C. Films (Film slot)
| Film | Length | Format |
|---|---|---|
| Construction / AI build-up (reel jaisa) | 15–30 sec | MP4 H.264, 1920×1080, 24/30 fps, **8 Mbps se kam**, sound optional |
| Drone / aerial tour (din + raat) | 30–60 sec | same |
| Interior walk-through (dollhouse ya furnished apartment) | 20–40 sec | same |
| Har film ka **phone version** | same | 1080×1920 vertical (ya 720p) — `mobileSrc` |
| Har film ka **poster** (pehla frame) | — | JPG/WebP 1920×1080 |

Video file 30 MB se kam rakhein (web ke liye). Asli high-quality copy alag Drive par rakhein.

### D. Interior
- **360° panorama** har unit type ka (equirectangular JPG, 8192×4096 ya 6000×3000) — "Interior tour" mein lagti hai.
- Furnished interior model (GLB) agar dollhouse view chahiye.

### E. Permission / likha hua
- Videos aur renders **website par lagane ki ijazat** (likhit, email kaafi hai).
- Client ka naam / logo dikhana hai ya nahi.
- Music agar video mein hai to uska license (warna bina sound bhejein).

## File kahan daalni hai (developer ke liye)
```
web/public/models/<project>-building.glb     → pilot.json  rise.model
web/public/renders/levels/lobby.webp …       → pilot.json  rise.stops[].image
web/public/films/drone.mp4, drone-phone.mp4, drone.jpg
                                             → pilot.json  films.items[] { title, src, mobileSrc, poster, caption }
```
Client ki videos/renders **GitHub par nahi** jaati (roadmap rule: unreleased client renders share nahi karne).
