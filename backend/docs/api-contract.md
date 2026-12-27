# Public API contract

Read-only, no authentication. Base URL (local): `http://localhost:3000/api`. All responses are JSON.
Frontend should treat this file as the source of truth; update it together with any API change.

| Method | URL | Purpose |
|--------|-----|---------|
| GET | `/projects/:slug` | Project with branding, sections, floors, views, types, stats |
| GET | `/projects/:slug/units` | Filtered, sorted, paginated unit list |
| GET | `/projects/:slug/units/:id` | One unit: type, plans, section, floor, masks per view |

Demo project slug: `aurelia-residences`. Slugs are case-insensitive.
"section" = a building (A, B, C ...).

## Errors

```json
{ "error": { "code": "not_found | invalid_query | internal", "message": "...", "details": [ { "param": "areaMin", "message": "..." } ] } }
```

| Status | When |
|--------|------|
| 400 | `invalid_query`: bad/unknown query parameter. `details` lists every problem |
| 404 | `not_found`: unknown project or unit |
| 500 | `internal`: unexpected error (no internals leaked) |

## GET /projects/:slug

```json
{
  "slug": "aurelia-residences",
  "name": "Aurelia Residences",
  "tagline": "Contemporary residences",
  "branding": { "logoUrl": "...", "heroImageUrl": "...", "primaryColor": "#0E1A2B", "accentColor": "#C3A06C" },
  "sections": [ { "id": "ar-b-A", "name": "A", "floors": 12, "unitCount": 96, "availableCount": 51, "fromPrice": 312000 } ],
  "floors":   [ { "number": 1, "unitCount": 40, "availableCount": 22 } ],
  "views":    [ { "key": "masterplan", "label": "Masterplan", "imageUrl": "..." } ],
  "types":    [ { "code": "T2", "name": "Two-room apartment", "rooms": 2, "unitCount": 168 } ],
  "stats":    { "unitCount": 480, "available": 0, "reserved": 0, "sold": 0, "priceMin": 0, "priceMax": 0, "areaMin": 0, "areaMax": 0 }
}
```

`floors` is aggregated over all sections. `fromPrice` = cheapest available unit with a price (or `null`).
Image URLs are relative to the site/CDN that serves the assets.

## GET /projects/:slug/units

| Param | Example | Meaning |
|-------|---------|---------|
| `areaMin`, `areaMax` | `50`, `90.5` | m², inclusive |
| `priceMin`, `priceMax` | `400000` | inclusive. Units without a price never match |
| `rooms` | `2,3` | list (or repeat the param) |
| `floor` | `1,5,12` | list |
| `section` | `A,B` | building names, case-insensitive |
| `type` | `T2` | unit type codes, case-insensitive |
| `status` | `available,reserved` | `available`, `reserved`, `sold` |
| `sort` | `price:desc` | `code` (default), `price`, `area`, `rooms`, `floor`; `:asc` (default) or `:desc`. Units without a price are always last. Ties: natural `code` order |
| `page` | `1` | default 1 |
| `pageSize` | `24` | default 24, max 100 |

Filters combine with AND; values inside one filter combine with OR. Empty values are ignored.
Unknown parameters return 400 (so typos are not silently ignored).

```json
{
  "items": [ { "id": "ar-u-A-1-01", "code": "A.1.01", "section": "A", "floor": 1, "rooms": 2, "area": 71, "terrace": 12,
               "price": 585000, "pricePerM2": 8239, "status": "available", "orientation": "N", "type": "T2" } ],
  "pagination": { "page": 1, "pageSize": 24, "total": 480, "totalPages": 20 }
}
```

A page past the end returns `items: []` with correct totals.

## GET /projects/:slug/units/:id

```json
{
  "id": "ar-u-C-7-03", "code": "C.7.03", "status": "available", "rooms": 3, "area": 101, "terrace": 18,
  "price": 912000, "pricePerM2": 9030, "orientation": "E", "floor": 7,
  "section": { "id": "ar-b-C", "name": "C", "floors": 12 },
  "type": { "code": "T3", "name": "Three-room apartment", "rooms": 3 },
  "plans": [ { "kind": "floor_plan", "title": "...", "url": "/assets/plans/t3-floor.svg" },
             { "kind": "furnished_plan", "title": "...", "url": "..." } ],
  "masks": {
    "masterplan":  [ [ [x, y], [x, y], [x, y], [x, y] ] ],
    "floor-plans": [ [ [x, y], [x, y], [x, y], [x, y] ] ]
  }
}
```

`masks` is keyed by view `key` (same keys as `views` in the project response). Each view holds a list of polygons
(a unit may have several); each polygon is a list of `[x, y]` points in **percent (0-100) of the view image**.
`type` is `null` and `plans` is `[]` if the unit has no type. `kind` is `floor_plan`, `furnished_plan` or `site_plan`.

> Mask / plan data in the demo seed is placeholder geometry. Real masks are entered by the admin tool (later task).

## HTTP caching

All 200 responses carry a weak `ETag` and `Cache-Control: public, max-age=0, must-revalidate`.
Send `If-None-Match` to get a cheap `304 Not Modified`. `Server-Timing: app;dur=...` shows server time.
