# Admin panel — usability test kit (roadmap week 27)

The roadmap's "Usability test" and "Fix usability issues" need real people. This kit makes the session quick to run.
**Who:** the PM + one person from the 3D team who has not used the admin panel before. **Time:** 60–75 minutes.

## Before the session (10 min, the developer)
1. Start backend + website with a fresh demo (memory mode): `STORAGE_DIR` pointing to an empty folder.
2. Have ready: 6–10 renders of one camera (same size), the ID pass of the first render, 2 floor plans, a logo.
3. Open `/admin` signed in as the tester's own account (invite them from **Team & invites** — that is task 0).

## Rules
- The tester thinks aloud. The observer **does not help** — only writes down what happens.
- A task counts as *done* when the result is visible (on the website, the preview link or the audit log).
- Note the time per task and every moment of doubt ("where is…", "what does … mean").

## Tasks (the tester builds a demo project alone)

| # | Task | Done when |
|---|------|-----------|
| 0 | Accept the invite link and sign in | lands on Overview |
| 1 | Duplicate "Onyx Residences" into "Demo — <name>" with units set to available | new draft project in the picker |
| 2 | In Project settings: currency USD, add Urdu, contact phone + e-mail | saved, no red fields |
| 3 | Structure: add section **G** with 4 floors and move it to the top | saved |
| 4 | Units: mark 3 units sold and change one price | website shows it (Units → View website) |
| 5 | Import & export: export Excel, change 2 prices, import it back | preview showed "2 updated", then confirmed |
| 6 | Camera views: new view "Aerial", upload the renders, upload the night set | frames play in the preview |
| 7 | Masks: run the ID pass, give every area its unit code, save | "Saved … areas" |
| 8 | Replace render 2 with the corrected render | "masks kept" message |
| 9 | Plans: upload the plans, link them, read the validation report | 0 errors |
| 10 | Branding: logo + colours, check the preview | saved |
| 11 | Content: headline + disclaimer in English and Urdu | both tabs 2/6 or more |
| 12 | Notifications: lead e-mails to yourself + WhatsApp number | saved |
| 13 | Create a preview link and open it on your phone | the draft opens with your branding |
| 14 | Publish the project | badge says Published |
| 15 | A lead comes in (observer sends one): assign it to yourself, add a note, mark contacted, export leads | CSV downloaded |

## Notes sheet (copy per task)

| Task | Time | Done? | Where did they hesitate? | What did they say? | Severity (1 blocker · 2 slow · 3 cosmetic) |
|------|------|-------|---------------------------|--------------------|---------------------------------------------|
|      |      |       |                           |                    |                                             |

## After the session
1. Sort the notes by severity. Everything rated 1 or 2 goes into the next sprint ("Fix usability issues").
2. The audit log (Company → Audit log) shows exactly what the tester did and when — attach a screenshot to the notes.
3. Re-run `tools/e2e/p10-assets-leads.js` after the fixes so nothing else broke.
