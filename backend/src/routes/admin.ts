import { Router, type NextFunction, type Request, type Response } from "express";
import { verifyPassword } from "../auth/password.js";
import { signSession } from "../auth/token.js";
import { canSeeOrg, orgScope } from "../auth/access.js";
import { requireAuth, requirePermission, SESSION_COOKIE } from "../auth/middleware.js";
import type { AdminStore, ProjectRec } from "../auth/store.js";
import { checkProject, slugify } from "../projects/validate.js";
import { hashPassword } from "../auth/password.js";
import { canAssignRole, checkMember } from "../auth/members.js";
import type { Request as Req } from "express";
import { checkLead } from "../leads/validate.js";
import { sendLeadEmail } from "../leads/email.js";
import { rateLimit } from "../security/middleware.js";
import { loginFailed, loginLocked, loginOk } from "../auth/lockout.js";
import { audit } from "../admin/audit.js";

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);



/** API shape of a project. `managed` = added in the admin panel (has its own image + pins). */
const projectJson = (p: ProjectRec) => ({
  id: p.id, slug: p.slug, name: p.name, city: p.city, tagline: p.tagline, image: p.heroImageUrl,
  floors: p.floors, hotspots: p.hotspots, managed: p.hotspots.length > 0, organizationId: p.organizationId, visibility: p.visibility,
  currency: p.currency, languages: p.languages, defaultLanguage: p.defaultLanguage, showPrices: p.showPrices, contact: p.contact, published: p.published,
  createdAt: p.createdAt, updatedAt: p.updatedAt,
});

/** Login, leads (public create + admin inbox), projects. Mounted at /api. */
export function adminRouter(store: AdminStore) {
  const r = Router();
  const secure = process.env.NODE_ENV === "production";

  /* ---------------- auth ---------------- */
  r.post(
    "/auth/login",
    rateLimit({ windowMs: 60_000, max: 10 }),
    wrap(async (req, res) => {
      const email = String(req.body?.email ?? "").trim().toLowerCase().slice(0, 200);
      const password = String(req.body?.password ?? "").slice(0, 200);
      if (email && loginLocked(email)) {
        return res.status(429).json({ error: { code: "locked", message: "Too many wrong attempts. Try again in 15 minutes." } });
      }
      const user = email && password ? await store.userByEmail(email) : null;
      // same answer + similar time for unknown e-mail and wrong password
      const ok = user ? await verifyPassword(password, user.passwordHash) : await verifyPassword(password, "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
      if (!user || !ok) {
        if (email) loginFailed(email);
        return res.status(401).json({ error: { code: "invalid_login", message: "Wrong e-mail or password" } });
      }
      loginOk(email);
      await store.touchLogin(user.id);
      await audit(store, req, { action: "auth.login", entity: "user", entityId: user.id, organizationId: user.organizationId, summary: `${user.name} signed in` }, { id: user.id, email: user.email, name: user.name, org: user.organizationId });
      const token = signSession({ sub: user.id, email: user.email, role: user.role, org: user.organizationId });
      res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200${secure ? "; Secure" : ""}`);
      res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role, organizationId: user.organizationId } });
    })
  );
  /* ---------------- sign-up: a new member gets their own organisation ---------------- */
  r.post(
    "/auth/register",
    rateLimit({ windowMs: 60_000, max: 5 }),
    wrap(async (req, res) => {
      if (process.env.ALLOW_SIGNUP === "0") return res.status(403).json({ error: { code: "signup_closed", message: "Sign-up is closed. Ask your admin for an account." } });
      const check = checkMember(req.body ?? {}, "CLIENT_ADMIN");
      const company = String(req.body?.company ?? "").trim().replace(/\s+/g, " ");
      const errors: Record<string, string> = check.ok ? {} : { ...check.errors };
      if (company.length < 2 || company.length > 80) errors.company = "Company name must be 2–80 characters";
      if (!check.ok || Object.keys(errors).length) return res.status(422).json({ error: { code: "invalid", message: Object.values(errors)[0], fields: errors } });
      const { name, email, password } = check.value;
      if (await store.userByEmail(email)) {
        return res.status(409).json({ error: { code: "duplicate", message: "An account with this e-mail already exists. Please sign in.", fields: { email: "Already registered" } } });
      }
      const base = slugify(company);
      let slug = base;
      for (let i = 2; await store.orgSlugTaken(slug); i++) slug = `${base}-${i}`;
      const org = await store.createOrganization(company, slug);
      const user = await store.createUser({ email, name, role: "CLIENT_ADMIN", organizationId: org.id, passwordHash: await hashPassword(password) });
      await audit(store, req, { action: "org.create", entity: "organisation", entityId: org.id, organizationId: org.id, summary: `${name} signed up and created ${company}` }, { id: user.id, email: user.email, name: user.name, org: org.id });
      const token = signSession({ sub: user.id, email: user.email, role: user.role, org: user.organizationId });
      res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200${secure ? "; Secure" : ""}`);
      res.status(201).json({ token, user: { ...user, organizationName: org.name } });
    })
  );

  r.post("/auth/logout", (_req, res) => {
    res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`);
    res.json({ ok: true });
  });
  r.get(
    "/auth/me",
    requireAuth,
    wrap(async (req, res) => {
      const s = req.session!;
      const org = s.org ? await store.organization(s.org) : null;
      const me = s.sub === "admin-token" ? null : await store.getUser(s.sub);
      res.json({ user: { ...s, id: s.sub, name: me?.name ?? null, organizationName: org?.name ?? null, organizationSlug: org?.slug ?? null } });
    })
  );

  /* ---------------- public: create a lead ---------------- */
  r.post(
    "/projects/:slug/leads",
    rateLimit({ windowMs: 60_000, max: 5 }),
    wrap(async (req, res) => {
      const project = await store.projectBySlug(req.params.slug);
      // private projects take no public enquiries (same answer as an unknown project, so they can't be discovered)
      // draft projects take no enquiries either (they are hidden from buyers until published)
      if (!project || project.visibility === "PRIVATE" || !project.published) return res.status(404).json({ error: { code: "not_found", message: "Unknown project" } });
      const check = checkLead(req.body ?? {});
      if (!check.ok) {
        if (check.spam) console.warn(`[lead] spam blocked from ${req.ip}`);
        return res.status(check.status).json({ error: { code: check.spam ? "rejected" : "invalid", message: "Please check the form", fields: check.errors } });
      }
      const dbCode = check.lead.unitId ? await store.unitCode(project.id, check.lead.unitId) : null;
      // explorer-only units (villa plans, demo blocks) are sent as "<project>:<CODE>" — keep the code for the sales team
      const unitCode = dbCode ?? (check.lead.unitId?.match(/:([A-Z]{1,3}\.[\d.]+)$/)?.[1] ?? null);
      const lead = await store.createLead({ ...check.lead, unitId: dbCode ? check.lead.unitId : null, projectId: project.id, organizationId: project.organizationId, unitCode });
      // Notification settings (admin → Notifications): chosen team members + extra addresses; else LEADS_NOTIFY_EMAIL
      const full = await store.getProject(project.id);
      const n = full?.notifications;
      const memberMails = n?.memberIds.length ? (await store.listMembers({ organizationId: project.organizationId ?? undefined })).filter((m) => n.memberIds.includes(m.id)).map((m) => m.email) : [];
      const to = [...new Set([...memberMails, ...(n?.emails ?? [])])];
      void sendLeadEmail({ project: project.name, name: lead.name, phone: lead.phone, email: lead.email, message: lead.message, unitCode, url: req.get("referer") ?? null }, to);
      res.status(201).json({ ok: true, id: lead.id });
    })
  );

  /* admin lead inbox → routes/leads.ts (filters, notes, assignee, export) */

  /* ---------------- team members (organisation-scoped) ---------------- */
  const memberJson = (m: Awaited<ReturnType<AdminStore["listMembers"]>>[number], req: Req) => ({ ...m, you: m.id === req.session!.sub });

  r.get(
    "/admin/users",
    requirePermission("users:manage"),
    wrap(async (req, res) => {
      res.json({ users: (await store.listMembers(orgScope(req.session!))).map((m) => memberJson(m, req)) });
    })
  );

  r.post(
    "/admin/users",
    rateLimit({ windowMs: 60_000, max: 20 }),
    requirePermission("users:manage"),
    wrap(async (req, res) => {
      const s = req.session!;
      const check = checkMember(req.body ?? {}, "SALES_AGENT");
      if (!check.ok) return res.status(422).json({ error: { code: "invalid", message: Object.values(check.errors)[0], fields: check.errors } });
      if (!canAssignRole(s.role, check.value.role)) return res.status(403).json({ error: { code: "forbidden", message: "You can't give this role" } });
      if (await store.userByEmail(check.value.email)) {
        return res.status(409).json({ error: { code: "duplicate", message: "This e-mail already has an account", fields: { email: "Already registered" } } });
      }
      const { password, ...rest } = check.value;
      const created = await store.createUser({ ...rest, organizationId: s.org ?? null, passwordHash: await hashPassword(password) });
      await audit(store, req, { action: "user.add", entity: "user", entityId: created.id, summary: `Added ${created.name} (${created.email}) as ${created.role.replace("_", " ").toLowerCase()}` });
      res.status(201).json({ user: memberJson(created, req) });
    })
  );

  r.delete(
    "/admin/users/:id",
    requirePermission("users:manage"),
    wrap(async (req, res) => {
      const s = req.session!;
      const m = await store.getUser(req.params.id);
      if (!m || !canSeeOrg(s, m.organizationId)) return res.status(404).json({ error: { code: "not_found", message: "Member not found" } });
      if (m.id === s.sub) return res.status(409).json({ error: { code: "self", message: "You can't remove your own account" } });
      if (!canAssignRole(s.role, m.role)) return res.status(403).json({ error: { code: "forbidden", message: "You can't remove this member" } });
      await store.deleteUser(m.id);
      await audit(store, req, { action: "user.remove", entity: "user", entityId: m.id, organizationId: m.organizationId, summary: `Removed ${m.name} (${m.email})` });
      res.status(204).end();
    })
  );

  /* ---------------- projects ---------------- */
  // Public list for the explorer. Privacy: a buyer only ever sees ONE client's PUBLIC projects —
  // ?org=<slug> (the client's own link /c/<slug>), otherwise the home organisation (PUBLIC_HOME_ORG, default Onyx Renders).
  r.get(
    "/projects",
    wrap(async (req, res) => {
      const want = String(req.query.org ?? "").trim().toLowerCase().slice(0, 80) || (process.env.PUBLIC_HOME_ORG ?? "onyx-renders");
      const org = await store.orgBySlug(want);
      res.setHeader("Cache-Control", "no-store");
      if (!org) return res.status(404).json({ error: { code: "not_found", message: "Unknown company link" } });
      const list = (await store.listProjects({ organizationId: org.id })).filter((p) => p.hotspots.length > 0 && p.visibility === "PUBLIC" && p.published);
      res.json({
        org: { name: org.name, slug: org.slug },
        projects: list.map((p) => {
          const { organizationId: _org, ...pub } = projectJson(p); // don't expose internal ids
          return pub;
        }),
      });
    })
  );

  // Company card for a public link (/c/<slug>) — name only
  r.get(
    "/orgs/:slug",
    wrap(async (req, res) => {
      const org = await store.orgBySlug(String(req.params.slug).toLowerCase());
      if (!org) return res.status(404).json({ error: { code: "not_found", message: "Unknown company link" } });
      res.json({ org: { name: org.name, slug: org.slug } });
    })
  );

  // The signed-in member's company + its public link
  r.get(
    "/admin/org",
    requireAuth,
    wrap(async (req, res) => {
      const s = req.session!;
      const org = s.org ? await store.organization(s.org) : null;
      if (!org) return res.status(404).json({ error: { code: "not_found", message: "No company for this account" } });
      res.json({ org: { ...org, publicPath: `/c/${org.slug}` } });
    })
  );

  // Admin list (organisation-scoped)
  r.get(
    "/admin/projects",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      res.json({ projects: (await store.listProjects(orgScope(req.session!))).map(projectJson) });
    })
  );

  r.post(
    "/admin/projects",
    rateLimit({ windowMs: 60_000, max: 30 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const check = checkProject(req.body ?? {});
      if (!check.ok) return res.status(422).json({ error: { code: "invalid", message: Object.values(check.errors)[0], fields: check.errors } });
      if (await store.nameTaken(check.value.name)) {
        return res.status(409).json({ error: { code: "duplicate", message: "A project with this name already exists", fields: { name: "Already used" } } });
      }
      const base = slugify(check.value.name);
      let slug = base;
      for (let i = 2; await store.slugTaken(slug); i++) slug = `${base}-${i}`;
      const s = req.session!;
      const created = await store.createProject({ ...check.value, slug, organizationId: s.org ?? null });
      await audit(store, req, { action: "project.create", entity: "project", entityId: created.id, organizationId: created.organizationId, summary: `Created project ${created.name}` });
      res.status(201).json({ project: projectJson(created) });
    })
  );

  r.patch(
    "/admin/projects/:id",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const existing = await store.getProject(req.params.id);
      // 404 (not 403) for other organisations' projects, so ids can't be probed
      if (!existing || !canSeeOrg(req.session!, existing.organizationId)) return res.status(404).json({ error: { code: "not_found", message: "Project not found" } });
      const check = checkProject({ ...projectJson(existing), ...(req.body ?? {}) });
      if (!check.ok) return res.status(422).json({ error: { code: "invalid", message: Object.values(check.errors)[0], fields: check.errors } });
      if (await store.nameTaken(check.value.name, existing.id)) {
        return res.status(409).json({ error: { code: "duplicate", message: "A project with this name already exists", fields: { name: "Already used" } } });
      }
      const updated = await store.updateProject(existing.id, check.value);
      const what = [
        existing.name !== updated.name ? `name → ${updated.name}` : "",
        existing.city !== updated.city ? `city → ${updated.city ?? "—"}` : "",
        existing.floors !== updated.floors ? `floors ${existing.floors} → ${updated.floors}` : "",
        JSON.stringify(existing.hotspots) !== JSON.stringify(updated.hotspots) ? "pins moved" : "",
        existing.heroImageUrl !== updated.heroImageUrl ? "new image" : "",
        existing.visibility !== updated.visibility ? `visibility → ${updated.visibility.toLowerCase()}` : "",
      ].filter(Boolean);
      await audit(store, req, { action: "project.update", entity: "project", entityId: updated.id, organizationId: updated.organizationId, summary: `${updated.name}: ${what.join(", ") || "saved"}` });
      res.json({ project: projectJson(updated) });
    })
  );

  r.delete(
    "/admin/projects/:id",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const existing = await store.getProject(req.params.id);
      if (!existing || !canSeeOrg(req.session!, existing.organizationId)) return res.status(404).json({ error: { code: "not_found", message: "Project not found" } });
      // Projects with imported units (Excel) are managed through the import, not deleted from the panel.
      if (existing.hotspots.length === 0) return res.status(409).json({ error: { code: "protected", message: "This project's units come from the Excel import and can't be deleted here" } });
      await store.deleteProject(existing.id);
      await audit(store, req, { action: "project.delete", entity: "project", entityId: existing.id, organizationId: existing.organizationId, summary: `Deleted project ${existing.name}` });
      res.status(204).end();
    })
  );
  return r;
}
