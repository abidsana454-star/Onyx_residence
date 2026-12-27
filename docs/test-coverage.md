# P11 · Test coverage

Backend: `npm run test:coverage` (node:test + c8), run in CI on every push.

| Metric | Result |
|---|---|
| Tests | 190 / 190 pass |
| Lines | 99.74 % |
| Branches | 97.80 % |
| Functions | 98.25 % |

New in P11: `privacy/retention.test.ts` (purge by age, off by default), delete-on-request checks in `routes/adminPanel2.test.ts` (agent 403, admin 204, lead + notes gone, audit line).

Web: TypeScript strict typecheck + production build in CI; end-to-end scripts in `tools/e2e/` (Playwright).
Note: `tools/e2e/p14-company-site.js` still targets the old home and needs updating to the v17 home.
