# P11 · Accessibility audit (WCAG 2.1 A/AA)

Tool: axe-core 4 (in Chrome via Playwright) + keyboard check.

| Page | Before | After |
|---|---|---|
| Home `/` | contrast issues | 0 violations |
| `/privacy` | — | 0 |
| `/login` | 2 (contrast, invisible white logo) | 0 |
| `/admin` overview | several contrast | 0 |
| `/admin/leads` | contrast | 0 |

## Fixes made
- Admin cream theme: grey/green text colours darkened (ink-600 #5a605c, ink-500 #5f6562, ink-400 #6b706d, accent-400/300 #2c7357) to reach 4.5:1.
- Sign-in card: muted text darkened (#566c70, #5e7377).
- ONYX wordmark was white on white/cream → dark variant in sign-in and admin sidebar.
- Privacy link added to the lead form + footer.

## Already in place
Skip link, visible focus rings, labels on all form fields, `prefers-reduced-motion` respected (intro, page turn, parallax), alt text on renders, 44 px tap targets on mobile.

## Manual checks still for the team
Screen reader pass (VoiceOver on iPhone) on unit page + lead form; 200 % zoom.
