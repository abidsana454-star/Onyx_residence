# Developer Notes — Week 16 (1–7 Jan 2027) · P5 Unit Detail Page

**1 Jan — Unit route & sharing 🟡**
Every unit has its own URL, title, description, canonical and Open Graph / X tags.
A branded share image (1200×630, ~115 KB) is generated per unit with its plan and price; WhatsApp / Copy link buttons.
Tests 35/35 — the real WhatsApp preview needs the live URL.

**2 Jan — Zoomable floor plan ✅**
Detailed plan with drag, pinch, Ctrl + scroll, double-tap, + / − and fullscreen.
Transform is written in requestAnimationFrame without React re-renders, so it is smooth.
Tests 10/10; phone pinch at 60 fps (p95 16.7 ms).

**4 Jan — Room legend ✅**
Numbered badges on the plan and a numbered legend with each room's area.
Both come from one room schedule, so they always match and add up to the unit area.
Tests 22/22 (apartments and villas).

**5 Jan — Key plans & compass ✅**
Floor key plan with the unit filled, site key plan with its section filled.
Compass arrow shows the side the unit faces.
Tests 25/25 on 5 units.

**6 Jan — Layouts / Facade toggle ✅**
Facade shows the render at the best angle with the unit's floor outlined (or a drawn elevation for masterplan buildings).
The `#facade` link opens straight on the facade.
Tests 30/30.

**7 Jan — Wrap-up 👤**
Regression green: backend 128/128, earlier browser tests, typecheck, lint.
Report and demo script ready; waiting for PM approval.
