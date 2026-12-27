import "dotenv/config";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { createApp } from "./app.js";
import { publicApi, setPublicRepository } from "./api/context.js";
import { unitsRouter } from "./routes/units.js";
import { adminRouter } from "./routes/admin.js";
import { createMemoryAdminStore, createPrismaAdminStore } from "./auth/store.js";
import { startLeadRetention } from "./privacy/retention.js";
import { initMonitoring } from "./monitoring/sentry.js";
import { buildDataset } from "./seed/dataset.js";
import { prisma } from "./lib/prisma.js";
import { overridesRouter } from "./routes/overrides.js";
import { siteContentRouter } from "./routes/siteContent.js";
import { filesRouter } from "./routes/files.js";
import { storageFromEnv } from "./storage/driver.js";
import { platformRouter } from "./routes/platform.js";
import { inventoryRouter, memoryUnitsRouter } from "./routes/inventory.js";
import { createMemoryInventory, projectFromDataset, type InventoryStore } from "./admin/inventory.js";
import { CLIENT_PROJECTS } from "./seed/clientProjects.js";
import { createMemoryJobQueue } from "./jobs/queue.js";
import { registerImageJobs } from "./media/variants.js";
import { createCleanup, registerCleanupJobs } from "./media/cleanup.js";
import { registerMaskJobs } from "./masks/build.js";
import { registerPdfJobs } from "./pdf/unitSheet.js";
import { createDataSync, registerSyncJobs, startSyncScheduler } from "./sync/dataSync.js";
import { automationRouter } from "./routes/automation.js";
import { createPrismaInventory } from "./admin/prismaInventory.js";
import { createInventoryRepository } from "./admin/publicRepository.js";
import { storageDir } from "./lib/jsonFile.js";
import { audit } from "./admin/audit.js";
import { assetsRouter } from "./routes/assets.js";
import { leadsRouter } from "./routes/leads.js";
import { projectExtrasRouter } from "./routes/projectExtras.js";
import { siteOriginChecker, sitesRouter } from "./routes/sites.js";
import { showcaseRouter } from "./routes/showcase.js";

const memory = process.env.PUBLIC_API_SOURCE === "memory";
if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
  if (memory && process.env.NODE_ENV !== "production") {
    // demo mode: a temporary key so login works out of the box (sessions end when the server restarts)
    process.env.AUTH_SECRET = randomBytes(32).toString("hex");
    console.warn("⚠  AUTH_SECRET not set — using a temporary demo key. Set it in .env for real use.");
  } else {
    console.warn("⚠  AUTH_SECRET is missing/short — login is disabled until you set it in .env (32+ random characters).");
  }
}
const ds = memory ? buildDataset() : null;
const adminStore = ds
  ? await createMemoryAdminStore(
      // the main product (Onyx Residences demo) + client child projects, each under its own company
      [{ id: ds.project.id, slug: ds.project.slug, name: ds.project.name }, ...CLIENT_PROJECTS.map((c) => c.project)],
      new Map(ds.units.map((u) => [u.id, u.code])),
      { auditFile: path.join(storageDir(), "audit-log.json"), projectsFile: path.join(storageDir(), "projects.json"), filesFile: path.join(storageDir(), "files.json") }
    )
  : createPrismaAdminStore(prisma);

// Admin inventory (sections, floors, unit types, units). Memory mode keeps it in STORAGE_DIR/inventory.json.
let inventory: InventoryStore;
if (ds) {
  const mem = createMemoryInventory({ file: path.join(storageDir(), "inventory.json"), seed: (id) => (id === ds.project.id ? projectFromDataset(ds) : CLIENT_PROJECTS.find((c) => c.project.id === id)?.inventory() ?? null) });
  inventory = mem;
  setPublicRepository(createInventoryRepository(mem, ds, async (slug) => (await adminStore.listProjects({})).find((p) => p.slug === slug) ?? null));
} else {
  inventory = createPrismaInventory(prisma);
}

const storage = await storageFromEnv();

// P9 automation: background jobs (image sizes, masks, PDF sheets, data sync, storage cleanup)
const queue = createMemoryJobQueue({ file: path.join(storageDir(), "jobs.json") });
const cleanup = createCleanup(adminStore, inventory, storage);
const dataSync = createDataSync(adminStore, inventory, { onChanged: (p) => publicApi.invalidateProject(p.slug) });
registerImageJobs(queue, adminStore, storage);
registerMaskJobs(queue, inventory, storage);
registerPdfJobs(queue, { getProject: (id) => adminStore.getProject(id), inv: inventory, storage });
registerSyncJobs(queue, adminStore, dataSync);
registerCleanupJobs(queue, cleanup);
queue.start({ concurrency: Number(process.env.JOB_CONCURRENCY || 2) });
startSyncScheduler(queue, adminStore);
// once a day: empty trash older than TRASH_DAYS
setInterval(() => void queue.add({ type: "storage.purge", title: "Empty old trash", dedupeKey: "purge" }), 24 * 3600_000).unref();
const app = createApp(publicApi, (a) => {
  a.use("/api", filesRouter(adminStore, storage, { queue }));
  a.use("/api", adminRouter(adminStore));
  a.use("/api", platformRouter(adminStore, { onProjectChanged: (slug) => publicApi.invalidateProject(slug) }));
  a.use("/api", inventoryRouter(adminStore, inventory, { onUnitsChanged: (slug) => publicApi.invalidateProject(slug) }));
  a.use("/api", assetsRouter(adminStore, inventory, storage, { onAssetsChanged: (slug) => publicApi.invalidateProject(slug) }));
  a.use("/api", leadsRouter(adminStore));
  a.use("/api", projectExtrasRouter(adminStore, inventory, { onProjectChanged: (slug) => publicApi.invalidateProject(slug) }));
  a.use("/api", showcaseRouter(adminStore, inventory));
  a.use("/api", sitesRouter(adminStore, inventory, { onSiteChanged: (p) => publicApi.invalidateProject(p.slug) }));
  a.use("/api/admin", automationRouter({ store: adminStore, inv: inventory, storage, queue, cleanup, sync: dataSync, onChanged: (p) => publicApi.invalidateProject(p.slug) }));
  a.use(
    "/api",
    overridesRouter(undefined, (req, projectId, summary) => void audit(adminStore, req, { action: "prices.update", entity: "project", entityId: projectId, summary }))
  );
  a.use("/api", siteContentRouter(undefined, (req, summary) => void audit(adminStore, req, { action: "website.update", entity: "website", entityId: "home", summary })));
  if (ds) a.use("/api/units", memoryUnitsRouter(adminStore, inventory, ds.project.id));
  else a.use("/api/units", unitsRouter);
}, { siteOrigin: siteOriginChecker(adminStore) });

// P11 monitoring: error reports to Sentry when SENTRY_DSN is set
if (await initMonitoring()) console.log("Error monitoring: Sentry on");

// P11 privacy: delete leads older than LEAD_RETENTION_DAYS (off when not set)
startLeadRetention(adminStore);

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
  console.log(`File storage: ${storage.kind === "r2" ? "Cloudflare R2 (" + process.env.R2_BUCKET + ")" : "local folder (" + (process.env.STORAGE_DIR || "backend/storage") + ")"}`);
  if (memory) console.log(`Demo login: ${process.env.SEED_ADMIN_EMAIL ?? "admin@onyxrenders.com"} / ${process.env.SEED_ADMIN_PASSWORD ? "(SEED_ADMIN_PASSWORD)" : "Onyx@Admin2026"}`);
});
