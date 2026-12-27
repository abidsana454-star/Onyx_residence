# M1 Pilot Launch — step by step (Roman Urdu)

**M1 ka matlab:** pehla asal client project app mein daalna, check karna, aur live karna. Weeks 20–21, Days 115–126.
Code ka kaam tayyar hai. Ab zyada tar kaam **aap aur PM** ne karna hai: client se files lena, check karna, demo dena,
accounts banana. Har step ke saath likha hai ke kya karna hai aur kaise pata chalega ke ho gaya.

---

## Day 115 — Client se files lena (Collect pilot assets)

**Kya hai:** client ki saari files ek folder mein jama karna.

1. Ek folder banayein, maslan `~/Pilot/green-heights/`. Ye **GitHub par nahi** jayega, kyun ke is mein client ki renders aur qeematein hain. Shared Drive par rakhein.
2. Is folder mein ye cheezein honi chahiye. Tafseel `pilot-folder.md` mein hai.
   - `pilot.json` — project ka naam, shehar, client ka naam, rang. `docs/m1/pilot.sample.json` copy kar ke bharein.
   - `units.xlsx` — units ki list.
   - `frames/` — building ki ghoomti hui tasveerein (`frame_000.jpg` …) aur unki ID tasveerein (`id_000.png` …).
   - `plans/` — har floor ka CAD naqsha SVG mein (`A-1.svg`, `A-2.svg` …).
   - `brand/logo.png` — client ka logo.
3. Terminal mein check chalayein:
   ```
   cd ~/Downloads/onyx-residence && node tools/pilot/pilot.mjs check ~/Pilot/green-heights
   ```
4. Folder mein `CHECKLIST.md` ban jayegi. ❌ wali cheezein client se mangwayein aur check dobara chalayein.

✅ **Ho gaya jab:** aakhir mein **"READY to import ✅"** aaye.

> Pehle practice kar lein: `node tools/pilot/pilot.mjs check docs/m1/sample-pilot`

---

## Day 116 — Data app mein daalna (Import pilot data)

**Kya hai:** ek command units database mein, tasveerein aur masks app mein, naqshe aur logo apni jagah daal deti hai.

**Zaroori:** is ke liye **database (Neon)** chahiye. Memory mode mein units import nahi hote.

1. Backend chal raha ho (`npm run dev`, Neon ke saath).
2. Pehle **dry run** karein. Is mein kuch badalta nahi, sirf ghaltiyan batayi jaati hain:
   ```
   export PILOT_EMAIL="admin@onyxrenders.com"
   export PILOT_PASSWORD="apna-admin-password"
   node tools/pilot/pilot.mjs import ~/Pilot/green-heights --dry-run
   ```
3. Folder mein `IMPORT-REPORT.md` khol kar dekhein: units ki file mein ghaltiyan, naqshon mein missing ya extra units.
4. Sab theek ho to asal import chalayein (`--dry-run` ke baghair):
   ```
   node tools/pilot/pilot.mjs import ~/Pilot/green-heights
   ```
5. Ye command khud ye sab karti hai:
   - Units database mein daalti hai. Naye sections (buildings) bhi khud bana deti hai.
   - Tasveeron se clickable floors (masks) banati hai, aur har dafa **naye folder** mein rakhti hai taake browser purani tasveer na dikhaye.
   - Sahi naqshe `web/public/floor-plans/` mein copy karti hai. Ghalat naqshe copy nahi hote.
   - Logo, naam, rang `web/src/config/pilot.json` mein likh deti hai.
6. Website kholein (`npm run dev`) aur dekhein. Phir GitHub par push karein (`git add . && git commit -m "Pilot import" && git push`), aur staging par check karein.

> Practice (database ke baghair, sirf tasveerein aur naqshe):
> `node tools/pilot/pilot.mjs import docs/m1/sample-pilot --skip units --units docs/m1/sample-pilot/units-sample.json`
> Practice ke baad wapas pehle jaisa karne ke liye: `git checkout web/src/config/pilot.json`, phir naye `web/public/renders/sample-heights-*`, `web/public/floor-plans` aur `web/public/brand/sample-heights-*` delete kar dein.

✅ **Ho gaya jab:** pilot project staging par nazar aaye.

---

## Day 117 — Masle theek karna (Fix pipeline issues)

**Kya hai:** asal data mein jo masle aayein, unhein theek kar ke likhna.

- `IMPORT-REPORT.md` ke aakhir mein **Issues log** ki table hai. Har masle ko `docs/m1/issues-log.md` mein likhein, theek karein, aur ✅ lagayein.
- Maine 8 masle pehle hi dhoond kar theek kar diye hain. Wo `issues-log.md` mein likhe hain: JPG renders, purani cached tasveerein, naye sections, ghalat naam wali naqsha file, waghaira.

✅ **Ho gaya jab:** issues log ki har line band ho.

---

## Day 118 — Client ka brand (Branding)

**Kya hai:** app client ke logo, naam aur rang mein nazar aaye.

- Ye sab `pilot.json` se khud lag jata hai: start page, login, header, page titles, aur buttons ka rang.
- Rang badalna ho to `web/src/config/pilot.json` mein `"accent": "#B88640"` jaisa rang likhein. Saare halke aur gehre shades app khud bana leti hai.
- Screenshots le kar PM ko dikhayein. Namoona: `docs/screenshots/m1-branding-login.png`.
- Languages: abhi sirf English hai. Urdu ya Arabic ke liye translation chahiye, wo baad ka kaam hai (P10).

✅ **Ho gaya jab:** PM look approve kar dein.

---

## Day 119 — Har unit check karna (Content QA)

**Kya hai:** har unit ko dekhna ke data, 3D mein click aur naqsha sahi hain.

1. Login kar ke menu kholein → **Content QA**, ya seedha `localhost:3000/admin/qa`.
2. App khud har unit ke liye 3 cheezein check karti hai:
   - **Data:** code, floor, kamre, area, status, aur qeemat.
   - **Mask (3D):** kya ye floor ghoomti building mein clickable hai.
   - **Floor plan:** kya ye unit CAD naqshe mein hai.
3. Laal (❌) wale pehle theek karein. Peele (⚠) dekh lein, ye zaroori nahi ke ghalat hon.
4. Har unit khud dekh kar **Checked** ka dabba tick karein. Note bhi likh sakti hain.
5. 100% ho jaye to **Export CSV** dabayein. Ye file QA ka record hai, shared folder mein rakhein.

Demo data mein is page ne ek asal masla pakra: tower ka floor 33 kisi bhi tasveer mein click nahi hota.

✅ **Ho gaya jab:** "Checked by a person" **100%** ho aur CSV save ho.

---

## Day 120 — Onyx management ko demo (Internal demo)

- `docs/m1/internal-demo.md` mein 10 minute ka script hai. Is mein likha hai ke kis minute kya dikhana aur kya kehna hai.
- Demo ke baad feedback usi file ki table mein likhein. Naye features PM ke paas jayenge (v2), bug theek honge.

✅ **Ho gaya jab:** feedback ki list likh li jaye.

---

## Day 121 — Mukhtalif devices par test (Device testing)

1. Automatic test (website aur backend chal rahe hon):
   ```
   cd tools/e2e && npm run m1:devices
   ```
   Ye desktop, iPhone, Android aur iPad ke size par, tez aur **slow 4G** dono par, 6 aham pages check karta hai, aur `docs/m1/device-matrix.md` bana deta hai. Abhi **48/48 pass** hain.
2. Asal browsers khud check karein: Safari, Firefox, Edge, apna iPhone ya Android, aur iPad. `device-matrix.md` ki neeche wali table mein ✅ ya ❌ likhein.

✅ **Ho gaya jab:** dono tables bhar jayein.

---

## Day 122 — Bugs theek karna (Bug fixing)

- Har bug `docs/m1/bug-log.md` mein likhein: kahan, kis device par, kaise nazar aata hai, aur kitna sangeen hai (critical / high / medium / low).
- Critical aur high wale pehle theek karein.

✅ **Ho gaya jab:** **zero critical** bugs khule hon.

---

## Day 123 — Raftaar (Performance)

```
node tools/perf/lighthouse.mjs                       # local production build par
node tools/perf/lighthouse.mjs https://staging-link  # staging par
```
Ye `docs/m1/performance-report.md` bana deta hai.

- Abhi: start page **89–93**, unit page **97**, login **100**.
- Start page slow 4G par **2.8 s** mein khulta hai, jabke goal 3 s se kam hai. ✅
- Masterplan pehle 3.85 MB load karta tha, ab **0.93 MB** karta hai: baqi tasveerein tab aati hain jab buyer ghumana shuru kare.
- Masterplan ka score abhi 60–65 hai. Ise Buffer week (B2) mein aur behtar karenge.

✅ **Ho gaya jab:** report save ho.

---

## Day 124 — Live setup (Production setup)

`docs/m1/production-setup.md` mein 8 hisse hain, sab step by step:
1. Neon database
2. Cloudflare R2 (files)
3. Render (backend)
4. Vercel (website) aur domain, SSL khud lag jata hai
5. Sentry (errors ki e-mail)
6. UptimeRobot (site band ho to alert)
7. Rozana backup. GitHub par `PROD_DATABASE_URL` secret lagate hi har raat backup banne lagta hai.
8. Aakhri check

⚠️ **Kharche ke liye PM ki ijazat lein.** Koi key ya password chat, WhatsApp ya GitHub par na daalein.
⚠️ Live database par `npm run db:seed` dobara na chalayein. Ab ye khud mana kar deta hai, kyun ke is se units aur leads mit jaate hain.

✅ **Ho gaya jab:** production site apne domain par khul jaye.

---

## Day 125 — Client ko demo (Client review)

- Wahi demo script (`internal-demo.md`), lekin client ke apne project par.
- Aakhir mein 4 sawal poochein: data sahi hai? qeemat dikhani hai ya nahi? enquiry e-mail kis ko jaye? launch ki tareekh theek hai?

✅ **Ho gaya jab:** feedback likh liya jaye.

---

## Day 126 — Launch aur jaiza (Launch + retrospective)

1. `docs/m1/launch-checklist.md` ki har line tick karein. Is mein admin password badalna, test lead bhejna aur backup restore test karna bhi shamil hai.
2. Launch karein.
3. `docs/m1/retrospective.md` bharein: kya achha gaya, kya nahi, agli dafa kya badlenge.

✅ **Ho gaya jab:** pilot live ho aur retrospective save ho.

---

### Yaad rakhne wali 3 baatein
1. **Unit code har jagah ek jaisa ho:** Excel mein `A.3.01`, naqshe mein `A-3-01`, aur ID tasveer mein floor 3 ka rang.
2. **Pehle `--dry-run`**, phir asal import.
3. Client ki files (renders, qeematein) **GitHub par nahi**, sirf shared Drive par.
