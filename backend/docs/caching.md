# Caching strategy

**Goal:** public reads are fast, and an admin change is visible right away.

## Server cache (in-process, `src/api/cache.ts`)

| Key | Holds | Used by |
|-----|-------|---------|
| `p:<slug>:snapshot` | whole project (sections, types, views, all units) | project + unit list |
| `p:<slug>:project` | built project response | `GET /projects/:slug` |
| `p:<slug>:list:<query>` | one filtered/sorted page | `GET .../units` (query is normalised, so `rooms=3,2` = `rooms=2,3,3`) |
| `p:<slug>:unit:<id>` | one unit detail | `GET .../units/:id` |

- Filtering/sorting runs in memory on the snapshot (480 units today, thousands are fine), so a cache miss costs
  one DB read, not one per filter.
- Safety-net TTL: 5 min (`CACHE_TTL_SECONDS`). "Not found" is remembered 15 s.
- Max 2000 entries (oldest dropped). Concurrent misses share one DB load.

## Automatic refresh when an admin changes something

Every write path calls `publicApi.invalidateProject(slug)` (already done in `POST /api/units/import`).
It drops every `p:<slug>:*` key. A load that was running during the invalidation is **not** stored, so stale data
can't come back. **Any new admin endpoint (edit unit, upload plan, change masks, change branding) must call it.**

## Browser / CDN

`ETag` + `Cache-Control: public, max-age=0, must-revalidate`: clients always revalidate, the server answers
`304` cheaply, so nobody sees old data. To lower load later, raise `max-age` (e.g. 30 s) and accept that delay.

## Limits

The cache lives in one process. With several API instances, either share invalidation (Redis pub/sub / shared
cache) or keep the TTL short. Changing the DB directly (SQL, not via the API) does not invalidate: restart or wait for the TTL.
