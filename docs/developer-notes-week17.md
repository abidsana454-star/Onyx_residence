# Developer Notes — Week 17 (8–14 Jan 2027) · P5 Unit Detail Page

**8 Jan — Info panel ✅**
Unit page shows title, section, floor, unit number, status and a full spec table.
Project setting NEXT_PUBLIC_SHOW_PRICES hides every price (page, Google data, share card, PDF, similar units).
Tested with prices on and off.

**9 Jan — Request-a-call form 🟡**
"Request a call" opens a modal that sends the lead with the unit to the leads API and shows a success message.
WhatsApp button appears when a sales number is set; sold units have no form.
Real e-mail arrival needs the Resend key on the live server.

**11 Jan — Copy link & back navigation ✅**
Copy link shows a "Link copied" toast.
"Back to all units" returns to the same list with the same filters.

**12 Jan — PDF download ✅**
Branded A4 PDF made on the server: plan, rooms, specs, key plan, compass, contact.
Every apartment and villa fits on one A4 page.

**13 Jan — Similar units ✅**
3–4 available homes of the same kind, chosen by rooms, size, price, building, floor and view.
Each card says why it was suggested.

**14 Jan — Wrap-up 👤**
All tests green (backend 128/128, browser tests weeks 14–17).
Report and demo ready; waiting for PM approval.
