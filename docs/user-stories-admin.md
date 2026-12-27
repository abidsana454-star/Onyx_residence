# Admin & client user stories (roadmap day 9)

Roles: **SUPER_ADMIN** (Onyx Renders staff, all clients) · **CLIENT_ADMIN** (developer's manager, own organisation) · **SALES_AGENT** (handles leads).

1. As any admin I log in with e-mail + password — AC: wrong e-mail and wrong password give the same message; 10 attempts/min limit; session 12 h.
2. As a client admin I upload the unit Excel — AC: all-or-nothing; error list with row + column; agents cannot import (403).
3. As a client admin I export the price list — AC: same columns as the template; only my organisation's project.
4. As a sales agent I see new leads first — AC: `/api/admin/leads` newest first, only my organisation.
5. As a sales agent I mark a lead Contacted / Won / Lost — AC: other organisations' leads return 404.
6. As Onyx Renders staff I can see every client — AC: SUPER_ADMIN has no organisation filter.
7. As a client admin I get an e-mail for every lead — AC: subject contains unit code + name; reply-to = buyer's e-mail.
8. As Onyx Renders I block spam — AC: honeypot, < 2.5 s submissions and > 5 leads/min/IP are rejected.
9. (P7) As a client admin I manage users of my organisation.
10. (P7) As a client admin I edit units, prices and statuses in a table without Excel.
11. (P7) As a client admin I upload renders, plans and masks for a new project.
12. (P8) As Onyx Renders I connect a client's own domain and embed widget.
