# Onyx Residence app — saara kaam kahan hai

| Kya | App mein kahan | Files |
|---|---|---|
| Magnolia Trace project (65 ghar, Plan A/B) | Projects → Magnolia Trace → **Open** | `web/src/data/magnolia.ts` |
| Site plan par clickable ghar | Masterplan (Magnolia active ho) | `web/public/projects/magnolia/` |
| Asli floor plans (Unit A / B) | Floor plans → Terrace A–O | `web/public/floor-plans/magnolia/` |
| GLB 3D model + plans | 3D Model → "Floor plans" button | `web/public/models/magnolia-trace-site.glb` |
| Client ke liye page | `http://localhost:3000/magnolia-trace` | `web/src/views/MagnoliaProject.tsx` |
| Client presentation (aik file, offline) | `docs/magnolia/Magnolia-Trace-Presentation.html` — double-click | `tools/presentation/` |
| Reels / films (villa, build reel) | Start page → Films | `web/public/films/` |
| Start page scroll story + villa tour | Start page | `web/public/renders/story/`, `renders/villa/` |
| **Prices & status** (admin) | Menu → Prices & status (`/admin/prices`) | `web/src/views/PricesPage.tsx`, `backend/src/routes/overrides.ts` |
| **3D mein ghar clickable** | 3D Model (Magnolia active) → ghar par click | `web/public/models/magnolia-trace-site.glb` (65 click boxes) |
| **Site visit booking** | Client page → "Book a site visit" / ghar ke card par "Book a visit" | `web/src/components/magnolia/VisitBooking.tsx` → Leads |
| **Brochure PDF** | Client page → ghar → "Brochure (PDF)" · `/magnolia-trace/brochure/27` | `web/src/views/MagnoliaBrochure.tsx` |
| **Compare** | Client page → ghar → "Compare" (3 tak) | `web/src/views/MagnoliaProject.tsx` |
| Naye project mein GLB + floor plans upload | Projects → Edit → neeche "3D model" aur "Floor plans" | `ProjectMediaPanel.tsx` |

Status / price ab **Prices & status** page se badlein (login admin) — sab jagah khud update hota hai.
Client ki files (GLB, plans, renders, films) GitHub par nahi jaati (`.gitignore`).
