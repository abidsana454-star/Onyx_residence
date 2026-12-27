# Data model (roadmap days 10–11)

```mermaid
erDiagram
  Organization ||--o{ User : has
  Organization ||--o{ Project : owns
  Project ||--o{ Building : has
  Project ||--o{ UnitType : has
  Project ||--o{ ProjectView : has
  Project ||--o{ Lead : receives
  Building ||--o{ Unit : has
  UnitType ||--o{ Unit : groups
  UnitType ||--o{ Plan : has
  ProjectView ||--o{ Mask : has
  Unit ||--o{ Mask : "clickable in"
  Unit ||--o{ Lead : "asked about"
```

| Model | Key fields | Notes |
|---|---|---|
| Organization | name, slug, plan (PROJECT / SUBSCRIPTION) | one per client (developer) — the separation boundary |
| User | email (unique), passwordHash (scrypt), role, organizationId | SUPER_ADMIN may have no organisation |
| Project | name, slug, branding colours, organizationId | |
| Building | name, floors | "section" in the API |
| Unit | code, floor, rooms, area (m²), terrace, price (PKR), status, orientation | UI shows sq ft / USD by preference |
| UnitType / Plan | plans per apartment type | |
| ProjectView / Mask | view image + polygons (% of image) per unit | render masks for the turntable live in `public/renders/*/masks.json` (per floor) |
| Lead | name, phone (normalised +92 / +1), email, message, source, status, unitId | status NEW → CONTACTED → WON / LOST |

Migrations: `backend/prisma/migrations/*` (latest: `20261102120000_auth_orgs_leads`).
