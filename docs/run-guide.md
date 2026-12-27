# Run guide — Mac par app chalana (step by step)

Ye wahi commands hain jo chat mein di gayeen, ek jagah. Folder maan liya hai: `~/Downloads/onyx-renders`.

## M1 pilot (30 Nov) — asal client project daalna

Poori guide: `docs/m1/pilot-guide-roman.md`. Teen commands yaad rakhein (project folder mein):
```bash
node tools/pilot/pilot.mjs check  ~/Pilot/<client-folder>               # Day 115: files poori hain?
node tools/pilot/pilot.mjs import ~/Pilot/<client-folder> --dry-run     # Day 116: pehle sirf check
node tools/pilot/pilot.mjs import ~/Pilot/<client-folder>               # phir asal import (database chahiye)
```
Content QA: login → menu → **Content QA** (`/admin/qa`).

## Naye features (22 Nov) — 3D model, interior, privacy

- Kuch naya install nahi karna, bas dono folders mein ek dafa `npm install` (backend mein naya package aaya hai: R2 ke liye).
- Uploads abhi `backend/storage/` folder mein save hoti hain. Backend start par likha aata hai: `File storage: local folder`.
- Memory mode mein backend band/restart karne se upload ki list khaali ho jati hai — dobara upload karein (Neon lagne ke baad nahi hoga).
- Test (dono servers chal rahe hon):
  ```bash
  cd ~/Downloads/onyx-residence/tools/e2e && npm install && npm run p6:assets && npm run p6
  ```

## VS Code se chalana (aasaan tareeqa)

Folder VS Code mein kholein (naam `onyx-renders`) → **Terminal → New Terminal** (Ctrl + `).
VS Code ka terminal khud project folder mein khulta hai, is liye neeche ki commands mein `cd ~/Downloads/onyx-renders/backend`
ki jagah sirf `cd backend` aur `cd web` likhein. Doosra terminal: terminal panel ke **+** se.

## Onyx Renders update (13 Nov) — purana `.env` badalna

Purani `.env` mein abhi bhi Onyx Renders wala e-mail / password ho sakta hai. Ek dafa ye chalayein (folder ka naam apna likhein,
`onyx-renders`):

```bash
cd ~/Downloads/onyx-renders/backend && cat > .env <<'EOF'
PUBLIC_API_SOURCE=memory
PORT=4000
SEED_ADMIN_EMAIL=admin@onyxrenders.com
SEED_ADMIN_PASSWORD=Onyx@Admin2026
EOF
```

Phir backend dobara chalayein (`npm run dev`) aur browser mein **Cmd + Shift + R**.

## 0. Nayi zip lagani ho (purana code hatana)

Purane servers band karein (jin terminals mein chal rahe hain wahan **Ctrl + C**), phir:

```bash
kill $(lsof -ti:4000) $(lsof -ti:3000) 2>/dev/null; echo done
cd ~/Downloads && rm -rf onyx-renders && ls onyx-renders*.zip
unzip -q onyx-renders.zip            # naam "onyx-renders (1).zip" ho to: unzip -q "onyx-renders (1).zip"
```

> Purana `onyx-renders` folder delete karna zaroori hai, warna purana code hi chalta rahega.

## 1. Backend (Terminal 1 — port 4000)

Pehli dafa login set karne ke liye `.env` file (brand e-mail + password):

```bash
cd ~/Downloads/onyx-renders/backend && cat > .env <<'EOF'
PUBLIC_API_SOURCE=memory
PORT=4000
SEED_ADMIN_EMAIL=admin@onyxrenders.com
SEED_ADMIN_PASSWORD=Onyx@Admin2026
EOF
npm install
npm run dev
```

Theek chal raha ho to:

```
API running on http://localhost:4000
Demo login: admin@onyxrenders.com / (SEED_ADMIN_PASSWORD)
```

Aage se sirf: `cd ~/Downloads/onyx-renders/backend && npm run dev`

## 2. Website (Terminal 2 — Cmd + T — port 3000)

```bash
cd ~/Downloads/onyx-renders/web && cp .env.example .env.local && npm install && npm run dev
```

`Ready` aaye to browser: `http://localhost:3000` — naya **start page** (purana dikhe to **Cmd + Shift + R**).
Login: `http://localhost:3000/login` (start page par upar **Sign in**).

## 3. Login

| | |
|---|---|
| E-mail | `admin@onyxrenders.com` |
| Password | `Onyx@Admin2026` (`O` aur `A` capital, beech mein `@`) |

Ya **Create an account** se naya account (password kam se kam 10 characters).

> ⚠️ Live server par lagane se pehle ye password zaroor badlein (ye chat mein likha ja chuka hai).

**E-mail / password badalna:** `cd ~/Downloads/onyx-renders/backend && open -e .env` → badal kar save (Cmd + S) → backend Ctrl + C → `npm run dev`.
Password kam se kam 10 characters, space na ho.

> Abhi **memory mode** hai: backend restart par sign-up wale accounts, projects aur leads mit jaate hain (sirf `.env` wala admin rehta hai).
> Hamesha ke liye database (PostgreSQL) chahiye — `docs/work-log.md` → Agle qadam.

## 4. App mein kahan kya hai

| Kahan | Kya |
|---|---|
| Header → **Projects** | projects ki list, **+ Add New Project** |
| Header → 👥 | **Team** — members add / remove |
| Header → **Leads** | buyers ki enquiries |
| Header → ❤️ | **Favourites page** (counter ke saath) |
| Unit card → 👁 | masterplan par unit dhoondta hai (best angle + highlight) |
| Login page → **Create an account** | naya member / company |
| Unit page → **Request a call / PDF brochure / Copy link** | enquiry, A4 PDF, link |
| `web/.env.local` → `NEXT_PUBLIC_SHOW_PRICES=0` | har jagah qeemat chhupao ("Price on request") |
| 3D Model / 3D Site → ☀️ 🌇 🌙 | background |
| Units list → dropdowns, **More filters**, pills, **Reset all** | filters (link copy kar ke share karein) |

## 4b. PostHog (analytics) chalu karna

1. posthog.com par free account → naya project → **Project settings → Project API key** (`phc_…`) copy.
2. `web/.env.local` mein:
   ```
   NEXT_PUBLIC_POSTHOG_KEY=phc_...
   NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
   ```
   (EU account ho to `https://eu.i.posthog.com`)
3. Website Ctrl + C → `npm run dev`.
4. App mein filter, unit, ❤️, 👁 use karein → PostHog → **Activity** mein events (1–2 minute).

Key na ho to app theek chalti hai, bas analytics nahi jaate.

## 5. Code check (naye terminal mein)

```bash
cd ~/Downloads/onyx-renders/web && npm run typecheck && npm run lint
cd ~/Downloads/onyx-renders/backend && npm test
```

> `npm run build` us terminal mein na chalayein jahan `npm run dev` chal raha ho.

## 6. Aam masle aur hal

| Error | Matlab | Hal |
|---|---|---|
| `Could not read package.json … /onyx-renders/package.json` | galat folder (`onyx-renders %`) | pehle `cd backend` ya `cd web` — prompt mein `backend %` / `web %` hona chahiye |
| `EADDRINUSE … :4000` (ya 3000) | purana server abhi chal raha hai | `kill $(lsof -ti :4000) 2>/dev/null; sleep 1; npm run dev` |
| `Wrong e-mail or password` | password galat / browser ne purana bhar diya | 👁 se check karein; terminal ki `Demo login:` line dekhein; ya **Create an account** |
| `Too many wrong attempts` | 5 galat koshishein → 15 min lock | backend Ctrl + C → `npm run dev` (lock khatam) |
| `Server not reachable` | backend band hai | Terminal 1 mein backend chalayein |
| `Too many attempts` / `429` | 1 minute mein bohot requests | 1 minute ruk jaayein |
| `npm warn deprecated eslint` | sirf warning | ignore |
| `AUTH_SECRET not set` | demo mode warning | theek hai; live par `.env` mein 32+ characters ka secret |
| Projects button / naya kaam nazar na aaye | purana folder chal raha hai | Step 0 dobara |

Server band karna ho to usi terminal mein **Ctrl + C** (window seedha band karne se server peeche chalta reh sakta hai).
