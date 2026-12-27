# Website live karna — GitHub (private) + Vercel + Render

Dec 2026. Asaan steps, Sana ke liye. Poori technical guide: `docs/m1/production-setup.md`.

> **Pehle:** Amna Sarwar (PM) ki approval. Plan sirf PM badal sakti hain.
> **Kabhi nahi:** `.env`, passwords, tokens ya keys GitHub par ya chat mein. Repo hamesha **Private**.

## 0. Go-live se pehle (zaroori)
1. Admin password `Onyx@Admin2026` badlein (Admin → Team & invites → apna account).
2. Ar. Awais Khalid se confirm karein: prices (Admin → Website → Home page → Prices), WhatsApp `923029855623`, address.
3. Office (Ogilvy) wala render: client ki ijazat ke baghair public site par na rakhein (abhi site par nahi hai).

## 1. GitHub — private repo
1. github.com → New repository → naam `onyx-residence` → **Private** → Create.
2. Mac Terminal (`~/Downloads/onyx-residence` mein):
   ```bash
   git init && git add . && git commit -m "Onyx Renders website v13"
   git branch -M main
   git remote add origin https://github.com/<aapka-username>/onyx-residence.git
   git push -u origin main
   ```
   `.gitignore` pehle se `.env`, `node_modules`, `.next`, `storage` ko bahar rakhta hai. Push se pehle `git status` mein `.env` nazar na aaye.

## 2. Backend — Render
1. render.com → New → Web Service → GitHub repo → Root Directory **`backend`**.
2. Build: `npm install && npm run build` · Start: `npm start`.
3. Environment (Render ke dashboard mein, chat mein nahi):
   `AUTH_SECRET` (32+ random characters), `PUBLIC_API_SOURCE=memory` (ya Neon ka `DATABASE_URL`), `CORS_ORIGIN=https://<vercel-site>`, `WEB_URL=https://<vercel-site>`.
4. **Persistent Disk** lagayein (mount `/var/data`) aur `STORAGE_DIR=/var/data`.
   Is ke baghair Admin → Website ki saved tabdeeliyan aur upload ki hui tasveerein har deploy par mit jayengi.

## 3. Website — Vercel
1. vercel.com → Add New → Project → `onyx-residence` → Root Directory **`web`** → Deploy.
2. Environment Variables:
   - `NEXT_PUBLIC_API_URL=https://<render-backend-url>`
   - `NEXT_PUBLIC_SITE_URL=https://<aapka-domain>` (Google aur WhatsApp preview ke liye sahi link)
3. Domain (jab khareedein): Vercel → Settings → Domains.

## 4. Check
- Home page khulti hai, film chalti hai, WhatsApp button Awais Khalid ki chat kholta hai.
- `https://<domain>/sitemap.xml` aur `/robots.txt` khulte hain.
- Link WhatsApp par bhej kar dekhein: teal preview tasveer "We render homes before they're built." aani chahiye.
- Admin → Website → Home page: ek heading badlein → Save → site reload → nayi heading. Phir "Original" se wapas.
