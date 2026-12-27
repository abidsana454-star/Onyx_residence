# Developer notes — new features (22 Nov 2026)

**Short (3 lines):** Projects can now carry files of any size (uploaded in resumable parts to local storage / R2).
Each project gets its own 3D model with clickable units → floor plan, plus 360° interior tours with door arrows.
Every company has its own public link and Public/Private projects, so no company sees another's projects.

| Area | Files |
|---|---|
| Storage drivers (local, R2) + signed links | `backend/src/storage/driver.ts` |
| GLB unit names | `backend/src/storage/glb.ts` |
| Upload / media / download routes | `backend/src/routes/files.ts` (mounted in `server.ts`, part uploads skip the rate limit in `app.ts`) |
| Store + schema | `backend/src/auth/store.ts` (files, org lookups, visibility), `prisma/schema.prisma`, 2 migrations |
| Privacy routes | `backend/src/routes/admin.ts` (`GET /projects?org=`, `/orgs/:slug`, `/admin/org`, private leads 404) |
| Upload client | `web/src/lib/uploads.ts` (parts, 3 parallel, retry, resume), `web/src/lib/mediaApi.ts` |
| Editor | `web/src/components/projects/ProjectMediaPanel.tsx`, `views/ProjectEditorPage.tsx` (visibility), `views/ProjectsPage.tsx` (public link, Private badge) |
| 3D | `components/viewer/ModelViewer.tsx` (decoders, pick, tint, floor cut), `views/ModelPage.tsx` |
| Interior | `components/viewer/PanoViewer.tsx`, `components/unit/InteriorTour.tsx`, unit page button |
| Company link | `web/src/app/c/[org]/page.tsx`, `lib/publicOrg.ts`, `store/AppStore.tsx` |
| Tests | `backend/src/projects/privacy.test.ts`, `backend/src/storage/storage.test.ts`, `tools/e2e/p6-media-privacy.js` (+ `assets-gen/`) |

Gotcha: three.js removes "." from object names (`A.1.01` → `A101`), so the viewer reads the original names from the glTF JSON.
