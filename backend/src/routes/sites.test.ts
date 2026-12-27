import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { createApp } from "../app.js";
import { adminRouter } from "./admin.js";
import { platformRouter } from "./platform.js";
import { projectExtrasRouter } from "./projectExtras.js";
import { siteOriginChecker, sitesRouter, verifyHost, type DnsLookup } from "./sites.js";
import { createMemoryAdminStore, type AdminStore } from "../auth/store.js";
import { createMemoryInventory, projectFromDataset } from "../admin/inventory.js";
import { buildDataset } from "../seed/dataset.js";
import { makeApi, dataset } from "../api/testUtil.js";
import { hashPassword } from "../auth/password.js";
import { checkCustomDomain, checkOrigin, checkSubdomain, normaliseHost, originAllowed } from "../projects/site.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

/** Fake DNS: shop.client.com → CNAME ok; apex client.com → same A as the target; wrong.com → elsewhere. */
const fakeDns: DnsLookup = {
  cname: async (h) => {
    if (h === "www.magnoliahomes.pk") return ["sites.onyxrenders.com."];
    if (h === "wrong.example.com") return ["someone-else.net"];
    throw new Error("ENODATA");
  },
  a: async (h) => {
    if (h === "sites.onyxrenders.com") return ["76.76.21.21"];
    if (h === "magnoliahomes.pk") return ["76.76.21.21"];
    throw new Error("ENOTFOUND");
  },
};

describe("P8 week 28–29: sites, domains, intro, usage, projects index, embed policy", () => {
  const ds = buildDataset();
  const P = ds.project.id;
  const SLUG = ds.project.slug;
  let store: AdminStore;
  let server: Server;
  let base = "";
  let tok = "";
  let otherTok = "";
  const H = (t?: string, origin = "http://localhost:3000") => ({ "Content-Type": "application/json", Origin: origin, ...(t ? { Authorization: `Bearer ${t}` } : {}) });
  const call = async (method: string, p: string, body?: unknown, t: string | null = tok) => {
    const r = await fetch(base + p, { method, headers: H(t ?? undefined), body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, any>, headers: r.headers }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };

  before(async () => {
    process.env.SITE_ROOT_DOMAIN = "onyxrenders.com";
    process.env.CNAME_TARGET = "sites.onyxrenders.com";
    store = await createMemoryAdminStore([{ id: P, slug: SLUG, name: ds.project.name }], new Map(ds.units.map((u) => [u.id, u.code])));
    const inv = createMemoryInventory({ file: null, seed: (id) => (id === P ? projectFromDataset(ds) : null) });
    server = createApp(
      makeApi(dataset).api,
      (a) => {
        a.use("/api", adminRouter(store));
        a.use("/api", platformRouter(store));
        a.use("/api", projectExtrasRouter(store, inv));
        a.use("/api", sitesRouter(store, inv, { dns: fakeDns }));
      },
      { siteOrigin: siteOriginChecker(store) }
    ).listen(0);
    await new Promise((ok) => server.once("listening", ok));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    tok = (await call("POST", "/api/auth/login", { email: "admin@onyxrenders.com", password: "Onyx@Admin2026" }, null)).body.token;
    assert.ok(tok);
    // a client admin of ANOTHER company must not touch this project
    const org = await store.createOrganization("Other Co", "other-co");
    await store.createUser({ email: "boss@other.co", name: "Other Boss", role: "CLIENT_ADMIN", organizationId: org.id, passwordHash: await hashPassword("Other@Pass2026") });
    otherTok = (await call("POST", "/api/auth/login", { email: "boss@other.co", password: "Other@Pass2026" }, null)).body.token;
    assert.ok(otherTok);
  });
  after(() => {
    server.close();
    delete process.env.SITE_ROOT_DOMAIN;
    delete process.env.CNAME_TARGET;
  });

  test("pure checks: subdomain, custom domain, origin, wildcard match", () => {
    assert.equal(checkSubdomain("Magnolia").ok && (checkSubdomain("Magnolia") as { value: string }).value, "magnolia");
    assert.equal(checkSubdomain("www").ok, false);
    assert.equal(checkSubdomain("-bad").ok, false);
    assert.equal(checkSubdomain("").ok, true);
    assert.equal(normaliseHost("https://WWW.Client.com/page?x=1"), "www.client.com");
    assert.equal(checkCustomDomain("http://1.2.3.4").ok, false);
    assert.equal(checkCustomDomain("magnolia.onyxrenders.com").ok, false);
    assert.equal(checkCustomDomain("www.magnoliahomes.pk").ok, true);
    assert.equal(checkOrigin("client.com").ok && (checkOrigin("client.com") as { value: string }).value, "https://client.com");
    assert.equal(checkOrigin("http://client.com").ok, false, "plain http only for localhost");
    assert.equal(checkOrigin("http://localhost:8080").ok, true);
    assert.equal(checkOrigin("https://client.com/page").ok, false, "no paths");
    assert.ok(originAllowed("https://shop.client.com", ["https://*.client.com"]));
    assert.ok(!originAllowed("https://client.com.evil.net", ["https://*.client.com"]));
    assert.ok(!originAllowed("http://shop.client.com", ["https://*.client.com"]));
  });

  test("DNS check: CNAME, apex A record, wrong target, nothing", async () => {
    assert.equal((await verifyHost("www.magnoliahomes.pk", fakeDns)).status, "active");
    assert.equal((await verifyHost("magnoliahomes.pk", fakeDns)).status, "active");
    const wrong = await verifyHost("wrong.example.com", fakeDns);
    assert.equal(wrong.status, "failed");
    assert.match(wrong.message!, /someone-else\.net/);
    assert.match((await verifyHost("nothing.example.com", fakeDns)).message!, /No DNS record/);
  });

  test("subdomain: set, reserved, unique across projects, resolve + TLS check", async () => {
    const g = await call("GET", `/api/admin/projects/${P}/site`);
    assert.equal(g.status, 200);
    assert.equal(g.body.cnameTarget, "sites.onyxrenders.com");
    assert.equal(g.body.site.subdomain, null);
    assert.equal((await call("PUT", `/api/admin/projects/${P}/site/subdomain`, { subdomain: "admin" })).status, 422);
    const s = await call("PUT", `/api/admin/projects/${P}/site/subdomain`, { subdomain: "residence" });
    assert.equal(s.status, 200);
    assert.deepEqual(s.body.urls.all, ["http://residence.onyxrenders.com:3000"]);
    // a second project can't take the same name
    const two = await call("POST", `/api/admin/projects/${P}/duplicate`, { name: "Magnolia Trace", units: "none" });
    assert.equal(two.status, 201, JSON.stringify(two.body));
    await call("PUT", `/api/admin/projects/${two.body.project.id}/publish`, { published: true });
    const P2 = two.body.project.id;
    assert.equal((await call("PUT", `/api/admin/projects/${P2}/site/subdomain`, { subdomain: "residence" })).status, 409);
    assert.equal((await call("PUT", `/api/admin/projects/${P2}/site/subdomain`, { subdomain: "magnolia" })).status, 200);
    // the website's middleware: host → project
    const r1 = await call("GET", "/api/sites/resolve?host=residence.onyxrenders.com", undefined, null);
    assert.equal(r1.body.slug, SLUG);
    assert.equal((await call("GET", "/api/sites/resolve?host=magnolia.onyxrenders.com", undefined, null)).body.slug, two.body.project.slug);
    assert.equal((await call("GET", "/api/sites/resolve?host=nobody.onyxrenders.com", undefined, null)).status, 404);
    assert.equal((await fetch(`${base}/api/sites/tls-check?domain=residence.onyxrenders.com`)).status, 200);
    assert.equal((await fetch(`${base}/api/sites/tls-check?domain=random.com`)).status, 404);
    // another company can't see or change it
    assert.equal((await call("PUT", `/api/admin/projects/${P}/site/subdomain`, { subdomain: "stolen" }, otherTok)).status, 404);
  });

  test("custom domains: add (checked at once), pending → verify, duplicate, remove, audit", async () => {
    const ok = await call("POST", `/api/admin/projects/${P}/site/domains`, { host: "https://www.MagnoliaHomes.pk/" });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.site.domains[0].host, "www.magnoliahomes.pk");
    assert.equal(ok.body.site.domains[0].status, "active");
    const pend = await call("POST", `/api/admin/projects/${P}/site/domains`, { host: "new.example.com" });
    assert.equal(pend.body.site.domains[1].status, "pending");
    assert.match(pend.body.site.domains[1].message, /No DNS record/);
    assert.equal((await call("POST", `/api/admin/projects/${P}/site/domains`, { host: "www.magnoliahomes.pk" })).status, 409);
    // pending domains are not served and get no certificate
    assert.equal((await call("GET", "/api/sites/resolve?host=new.example.com", undefined, null)).status, 404);
    assert.equal((await fetch(`${base}/api/sites/tls-check?domain=new.example.com`)).status, 404);
    assert.equal((await call("GET", "/api/sites/resolve?host=www.magnoliahomes.pk", undefined, null)).body.slug, SLUG);
    const v = await call("POST", `/api/admin/projects/${P}/site/domains/new.example.com/verify`);
    assert.equal(v.body.site.domains[1].status, "failed");
    const del = await call("DELETE", `/api/admin/projects/${P}/site/domains/new.example.com`);
    assert.equal(del.body.site.domains.length, 1);
    const log = await call("GET", "/api/admin/audit?limit=50");
    const actions = (log.body.entries ?? log.body.items ?? []).map((e: { action: string }) => e.action);
    for (const a of ["domain.subdomain", "domain.add", "domain.remove"]) assert.ok(actions.includes(a), `${a} in audit`);
  });

  test("CORS: the project's own addresses may call the API, others not", async () => {
    const mine = await fetch(`${base}/api/sites/${SLUG}`, { headers: { Origin: "https://www.magnoliahomes.pk" } });
    assert.equal(mine.headers.get("access-control-allow-origin"), "https://www.magnoliahomes.pk");
    const sub = await fetch(`${base}/api/sites/${SLUG}`, { headers: { Origin: "http://residence.onyxrenders.com:3000" } });
    assert.equal(sub.headers.get("access-control-allow-origin"), "http://residence.onyxrenders.com:3000");
    const evil = await fetch(`${base}/api/sites/${SLUG}`, { headers: { Origin: "https://evil.example" } });
    assert.equal(evil.headers.get("access-control-allow-origin"), null);
  });

  test("intro screen: validation, save, shown in the site data", async () => {
    assert.equal((await call("PUT", `/api/admin/projects/${P}/site/intro`, { imageUrl: "data:image/gif;base64,AAAA" })).status, 422);
    const s = await call("PUT", `/api/admin/projects/${P}/site/intro`, { enabled: true, tagline: "Life by the lake", buttonLabel: "Explore" });
    assert.equal(s.status, 200);
    assert.equal(s.body.site.intro.enabled, true);
    const site = await call("GET", `/api/sites/${SLUG}`, undefined, null);
    assert.equal(site.status, 200);
    assert.equal(site.body.intro.tagline, "Life by the lake");
    assert.equal(site.body.intro.buttonLabel, "Explore");
    assert.ok(site.body.units.length > 100);
    assert.equal(typeof site.body.units[0].status, "string");
  });

  test("embed: needs an allowed site, modes, policy for frame-ancestors", async () => {
    const off = await call("GET", `/api/sites/${SLUG}/embed-policy?mode=full`, undefined, null);
    assert.equal(off.body.allowed, false);
    assert.equal(off.body.reason, "off");
    assert.equal(off.body.frameAncestors, "'self'");
    assert.equal((await call("PUT", `/api/admin/projects/${P}/site/embed`, { enabled: true, allowedOrigins: [] })).status, 422);
    assert.equal((await call("PUT", `/api/admin/projects/${P}/site/embed`, { enabled: true, allowedOrigins: ["http://client.com"] })).status, 422);
    const on = await call("PUT", `/api/admin/projects/${P}/site/embed`, { enabled: true, allowedOrigins: ["www.client.com", "https://*.wixsite.com", "http://localhost:8080"], modes: ["masterplan", "finder"] });
    assert.equal(on.status, 200, JSON.stringify(on.body));
    assert.deepEqual(on.body.site.embed.allowedOrigins, ["https://www.client.com", "https://*.wixsite.com", "http://localhost:8080"]);
    const pol = await call("GET", `/api/sites/${SLUG}/embed-policy?mode=masterplan`, undefined, null);
    assert.equal(pol.body.allowed, true);
    assert.equal(pol.body.frameAncestors, "'self' https://www.client.com https://*.wixsite.com http://localhost:8080");
    assert.equal((await call("GET", `/api/sites/${SLUG}/embed-policy?mode=full`, undefined, null)).body.reason, "mode");
    assert.equal((await call("GET", `/api/sites/${SLUG}/embed-policy?mode=finder&origin=https://evil.example`, undefined, null)).body.reason, "origin");
    assert.equal((await call("GET", `/api/sites/${SLUG}/embed-policy?mode=finder&origin=https://shop.wixsite.com`, undefined, null)).body.allowed, true);
  });

  test("usage per project + projects index (Onyx team only)", async () => {
    const u = await call("GET", `/api/admin/projects/${P}/usage`);
    assert.equal(u.status, 200);
    assert.ok(u.body.usage.units > 100);
    assert.equal(typeof u.body.usage.storageBytes, "number");
    assert.ok("leads" in u.body.usage);
    const idx = await call("GET", "/api/admin/projects-index");
    assert.equal(idx.status, 200);
    assert.ok(idx.body.projects.length >= 2);
    const row = idx.body.projects.find((p: { slug: string }) => p.slug === SLUG);
    assert.ok(row.urls.includes("http://www.magnoliahomes.pk"));
    assert.equal(row.embed, true);
    assert.equal(idx.body.totals.projects, idx.body.projects.length);
    assert.equal((await call("GET", "/api/admin/projects-index", undefined, otherTok)).status, 403);
  });

  test("drafts and private projects are not served on their domain", async () => {
    await call("PUT", `/api/admin/projects/${P}/publish`, { published: false });
    const r = await call("GET", "/api/sites/resolve?host=residence.onyxrenders.com", undefined, null);
    assert.equal(r.body.published, false, "middleware shows 'coming soon'");
    assert.equal((await call("GET", `/api/sites/${SLUG}`, undefined, null)).status, 404);
    assert.equal((await call("GET", `/api/sites/${SLUG}/embed-policy?mode=finder`, undefined, null)).body.allowed, false);
    await call("PUT", `/api/admin/projects/${P}/publish`, { published: true });
    assert.equal((await call("GET", `/api/sites/${SLUG}`, undefined, null)).status, 200);
  });
});
