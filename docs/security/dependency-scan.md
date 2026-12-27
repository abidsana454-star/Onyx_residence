# P11 · Dependency scan

Tool: `npm audit` (runtime deps, `--omit=dev`), Dependabot (weekly), CodeQL (security-extended), gitleaks (secrets).

## Before / after
| Package set | Before | After |
|---|---|---|
| web | 11 (1 critical, 2 high) | 2 (1 high, 1 moderate) |
| backend | 10 (8 high) | 7 (high, see below) — 0 in request-handling code |

## What was upgraded
- `next` 15.5.28 → 15.5.31 (security patch line).
- `sharp` 0.34.5 → 0.35.6 (libvips CVEs fixed).
- `npm audit fix` (non-breaking) on web and backend.
- Added `@sentry/node` 9.x for monitoring.

## Accepted risks (reviewed, not fixed now)
| Package | Why it remains | Risk |
|---|---|---|
| `next` (moderate), `postcss` (high) | Fix needs Next 16 — a major upgrade, planned after go-live. `postcss` only runs at build time, not on the server. | Low |
| `prisma` CLI / `@prisma/config` / `effect` / `deepmerge-ts` | ReDoS in CLI/config tooling, not in the query engine used at runtime. | Low |
| `exceljs` → `unzipper` / `uuid` | Only "fix" is a downgrade to exceljs 1.7 (loses features). Excel import is admin-only behind login. | Low |

## CI
`.github/workflows/security-audit.yml` fails the build on any **critical** runtime issue and runs gitleaks on every push/PR. Dependabot opens grouped minor/patch PRs weekly; majors are ignored and done by hand.
