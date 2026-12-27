# Buyer user stories (roadmap day 8)

Format: **As a buyer I want … so that …** — acceptance criteria (AC).

1. **See the project at a glance** — AC: Masterplan opens on the tower render within 2 s on 4G; first frame shows before others load.
2. **Rotate the building** — AC: drag, arrow keys and ◀ ▶ buttons rotate in 10° steps; works with mouse and touch.
3. **Zoom into a floor** — AC: wheel / pinch / ± zoom 1–3×; drag pans when zoomed; Reset returns to 0° and 1×.
4. **See which floors have flats** — AC: hovering a floor colours it green (available) / amber (only reserved) / red (sold out) and shows "x of y available · From PKR …".
5. **Open a floor** — AC: clicking a floor opens a card with every unit, status and price; the list filters to that floor.
6. **Go to the floor plan** — AC: "Open floor plan" shows that building + floor with the plan.
7. **Search a unit by code** — AC: typing "T.15" shows only matching units.
8. **Filter by status** — AC: Available / Reserved / Sold chips with live counts.
9. **Filter by rooms** — AC: 1, 2, 3, 4, 5+; Any resets.
10. **Filter by budget** — AC: min / max in Crore; sold units (no price) are excluded when a budget is set.
11. **Filter by size** — AC: minimum sq ft presets.
12. **Sort** — AC: price ↑/↓, largest, floor.
13. **Share my search** — AC: the URL contains every filter; opening it on another device shows the same list.
14. **Scroll long lists smoothly** — AC: 500 units scroll without stutter (40 at a time).
15. **Recover from "no results"** — AC: empty state with one-click Reset.
16. **Save favourites** — AC: heart on cards and plans; count in header; "favourites only" filter; survives reload.
17. **See prices in my currency** — AC: PKR (Crore/Lakh) default, USD option; rate from settings.
18. **See sizes in my unit** — AC: sq ft default, m² option; price per sq ft updates.
19. **Compare value** — AC: dashboard "best value" list = lowest price per sq ft among available units.
20. **Read a unit page from Google** — AC: `/units/a-1-04` has title, description, price and availability in structured data.
21. **Ask about a unit** — AC: form with name + phone required; Pakistani and US numbers accepted; thank-you message; sales gets an e-mail.
22. **Use WhatsApp instead** — AC: WhatsApp button opens chat with the unit code pre-filled (when a number is configured).
23. **Book a viewing** — AC: menu "Book a viewing" opens the same form.
24. **Use it on my phone** — AC: 320–430 px: viewer on top, list as bottom sheet (peek / half / full).
25. **Explore the 3D model** — AC: 3D Model tab loads the GLB with progress; rotate / zoom / pan.
26. **Never get stuck** — AC: branded loading, 404 and error pages with Retry and Home.
