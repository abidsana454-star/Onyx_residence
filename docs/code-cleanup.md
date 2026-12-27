# P11 · Code cleanup report

Tool: knip (unused files / exports / dependencies), web app.

**Rule from the team: no files are deleted in P11.** This is a list for a later, reviewed cleanup.

| Type | Count | Notes |
|---|---|---|
| Unused files | ~70 | Old landing / v6 home / company components (kept as backup of earlier designs), e2e day scripts. Some are false positives: `public/v7/home.js`, `model3d.min.js`, decoders, `embed.js` (loaded at runtime). |
| Unused exports | 25 | Mostly helpers kept for upcoming P10 features. |
| Unused dependency | 1 | `@fontsource-variable/jost` (only used by the old v13 home backup). |

Done in P11: dependency upgrades, JSON-LD escaping, consistent error messages, retry logic in one place.
