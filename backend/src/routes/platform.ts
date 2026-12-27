import { createHash, randomBytes } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { canSeeOrg, orgScope } from "../auth/access.js";
import { requirePermission, SESSION_COOKIE } from "../auth/middleware.js";
import { canAssignRole, checkMember, ROLES } from "../auth/members.js";
import { hashPassword } from "../auth/password.js";
import type { AdminStore, InviteRec } from "../auth/store.js";
import { signSession, type Role } from "../auth/token.js";
import { slugify } from "../projects/validate.js";
import { checkSettings, CURRENCIES, LANGUAGES, type ProjectSettings } from "../projects/settings.js";
import { sendInviteEmail } from "../leads/email.js";
import { rateLimit } from "../security/middleware.js";
import { audit, AUDIT_ACTIONS, describeChanges } from "../admin/audit.js";

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const notFound = (res: Response, what = "Not found") => res.status(404).json({ error: { code: "not_found", message: what } });
const ROLE_LABEL: Record<Role, string> = { SUPER_ADMIN: "Super admin", CLIENT_ADMIN: "Admin", SALES_AGENT: "Sales agent" };
const INVITE_DAYS = Number(process.env.INVITE_DAYS ?? 7);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const inviteStatus = (i: InviteRec, now = new Date()) => (i.acceptedAt ? "accepted" : i.revokedAt ? "revoked" : i.expiresAt <= now ? "expired" : "pending");
const inviteJson = (i: InviteRec) => ({
  id: i.id, organizationId: i.organizationId, email: i.email, role: i.role, invitedByName: i.invitedByName,
  createdAt: i.createdAt, expiresAt: i.expiresAt, acceptedAt: i.acceptedAt, revokedAt: i.revokedAt, status: inviteStatus(i),
});

/** Base URL of the website, for invite links. */
function webUrl(req: Request) {
  const fromEnv = (process.env.WEB_URL ?? "").replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  const origin = req.get("origin") ?? "";
  return /^https?:\/\/[^\s/]+$/.test(origin) ? origin : "http://localhost:3000";
}

export const settingsOf = (p: { name: string; slug: string; currency: string; languages: string[]; defaultLanguage: string; showPrices: boolean; contact: ProjectSettings["contact"] }): ProjectSettings => ({
  name: p.name, slug: p.slug, currency: p.currency, languages: p.languages, defaultLanguage: p.defaultLanguage, showPrices: p.showPrices, contact: { ...p.contact },
});

/**
 * Admin foundation (roadmap week 23): organisations, invites, project settings, audit log. Mounted at /api.
 * `onProjectChanged(slug)` refreshes the public API cache after settings that change what buyers see.
 */
export function platformRouter(store: AdminStore, hooks: { onProjectChanged?: (slug: string) => void } = {}) {
  const r = Router();
  const secure = process.env.NODE_ENV === "production";

  /* ───────────── organisations (super admin) ───────────── */
  r.get(
    "/admin/organisations",
    requirePermission("orgs:manage"),
    wrap(async (_req, res) => res.json({ organisations: await store.listOrganizations() }))
  );

  r.post(
    "/admin/organisations",
    rateLimit({ windowMs: 60_000, max: 20 }),
    requirePermission("orgs:manage"),
    wrap(async (req, res) => {
      const name = String(req.body?.name ?? "").trim().replace(/\s+/g, " ");
      if (name.length < 2 || name.length > 80) return res.status(422).json({ error: { code: "invalid", message: "Company name must be 2–80 characters", fields: { name: "2–80 characters" } } });
      const wanted = String(req.body?.slug ?? "").trim().toLowerCase();
      const base = slugify(wanted || name);
      if (wanted && (await store.orgSlugTaken(base))) return res.status(409).json({ error: { code: "duplicate", message: "This link is already used by another company", fields: { slug: "Already used" } } });
      let slug = base;
      for (let i = 2; await store.orgSlugTaken(slug); i++) slug = `${base}-${i}`;
      const adminEmail = String(req.body?.adminEmail ?? "").trim().toLowerCase();
      if (adminEmail && !EMAIL.test(adminEmail)) return res.status(422).json({ error: { code: "invalid", message: "Enter a valid e-mail for the first admin", fields: { adminEmail: "Invalid e-mail" } } });
      if (adminEmail && (await store.userByEmail(adminEmail))) return res.status(409).json({ error: { code: "duplicate", message: "This e-mail already has an account", fields: { adminEmail: "Already registered" } } });
      const org = await store.createOrganization(name, slug);
      await audit(store, req, { action: "org.create", entity: "organisation", entityId: org.id, organizationId: org.id, summary: `Created organisation ${name} (/c/${slug})` });
      let invite = null;
      if (adminEmail) invite = await createInvite(req, { email: adminEmail, role: "CLIENT_ADMIN", organizationId: org.id, organisation: name });
      res.status(201).json({ organisation: { id: org.id, name, slug }, invite });
    })
  );

  /* ───────────── invites ───────────── */
  async function createInvite(req: Request, i: { email: string; role: Role; organizationId: string; organisation: string }) {
    const s = req.session!;
    // a newer invite replaces an older pending one for the same person and company
    for (const old of await store.listInvites({ organizationId: i.organizationId })) {
      if (old.email === i.email && inviteStatus(old) === "pending") await store.updateInvite(old.id, { revokedAt: new Date() });
    }
    const token = randomBytes(32).toString("base64url");
    const inviter = s.sub === "admin-token" ? null : await store.getUser(s.sub);
    const rec = await store.createInvite({
      organizationId: i.organizationId, email: i.email, role: i.role, tokenHash: hashToken(token),
      invitedById: inviter?.id ?? null, invitedByName: inviter?.name ?? null,
      expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
    });
    const link = `${webUrl(req)}/invite/${token}`;
    const mail = await sendInviteEmail({ to: i.email, organisation: i.organisation, role: ROLE_LABEL[i.role], invitedBy: inviter?.name ?? null, link, expiresAt: rec.expiresAt });
    await audit(store, req, { action: "user.invite", entity: "invite", entityId: rec.id, organizationId: i.organizationId, summary: `Invited ${i.email} as ${ROLE_LABEL[i.role]} to ${i.organisation}` });
    return { ...inviteJson(rec), link, emailed: mail === "sent" };
  }

  /** Which organisation an admin acts on: their own, or (super admin) the one they picked. */
  async function targetOrg(req: Request, res: Response) {
    const s = req.session!;
    const wanted = String(req.body?.organizationId ?? req.query.organizationId ?? "").trim();
    const id = s.role === "SUPER_ADMIN" && wanted ? wanted : s.org;
    const org = id ? await store.organization(id) : null;
    if (!org || !canSeeOrg(s, org.id)) {
      notFound(res, "Organisation not found");
      return null;
    }
    return org;
  }

  r.get(
    "/admin/invites",
    requirePermission("users:manage"),
    wrap(async (req, res) => {
      const s = req.session!;
      const all = s.role === "SUPER_ADMIN" && req.query.organizationId === "all";
      const org = all ? null : await targetOrg(req, res);
      if (!all && !org) return;
      const list = await store.listInvites(all ? {} : { organizationId: org!.id });
      res.json({ invites: list.slice(0, 100).map(inviteJson) });
    })
  );

  r.post(
    "/admin/invites",
    rateLimit({ windowMs: 60_000, max: 30 }),
    requirePermission("users:manage"),
    wrap(async (req, res) => {
      const s = req.session!;
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const role = String(req.body?.role ?? "SALES_AGENT") as Role;
      if (!EMAIL.test(email)) return res.status(422).json({ error: { code: "invalid", message: "Enter a valid e-mail address", fields: { email: "Invalid e-mail" } } });
      if (!ROLES.includes(role)) return res.status(422).json({ error: { code: "invalid", message: "Unknown role", fields: { role: "Unknown role" } } });
      if (!canAssignRole(s.role, role)) return res.status(403).json({ error: { code: "forbidden", message: "You can't give this role" } });
      if (await store.userByEmail(email)) return res.status(409).json({ error: { code: "duplicate", message: "This e-mail already has an account", fields: { email: "Already registered" } } });
      const org = await targetOrg(req, res);
      if (!org) return;
      res.status(201).json({ invite: await createInvite(req, { email, role, organizationId: org.id, organisation: org.name }) });
    })
  );

  r.post(
    "/admin/invites/:id/resend",
    rateLimit({ windowMs: 60_000, max: 20 }),
    requirePermission("users:manage"),
    wrap(async (req, res) => {
      const inv = await store.getInvite(req.params.id);
      if (!inv || !canSeeOrg(req.session!, inv.organizationId)) return notFound(res, "Invite not found");
      if (inv.acceptedAt) return res.status(409).json({ error: { code: "accepted", message: "This invite was already accepted" } });
      if (!canAssignRole(req.session!.role, inv.role)) return res.status(403).json({ error: { code: "forbidden", message: "You can't give this role" } });
      const org = await store.organization(inv.organizationId);
      res.json({ invite: await createInvite(req, { email: inv.email, role: inv.role, organizationId: inv.organizationId, organisation: org?.name ?? "your company" }) });
    })
  );

  r.delete(
    "/admin/invites/:id",
    requirePermission("users:manage"),
    wrap(async (req, res) => {
      const inv = await store.getInvite(req.params.id);
      if (!inv || !canSeeOrg(req.session!, inv.organizationId)) return notFound(res, "Invite not found");
      if (inv.acceptedAt) return res.status(409).json({ error: { code: "accepted", message: "This invite was already accepted" } });
      const rec = await store.updateInvite(inv.id, { revokedAt: new Date() });
      await audit(store, req, { action: "invite.revoke", entity: "invite", entityId: inv.id, organizationId: inv.organizationId, summary: `Cancelled the invite for ${inv.email}` });
      res.json({ invite: inviteJson(rec) });
    })
  );

  /* public: look at / accept an invite (the token in the link is the only key) */
  const findInvite = async (token: string) => (/^[A-Za-z0-9_-]{20,100}$/.test(token) ? store.inviteByTokenHash(hashToken(token)) : null);

  r.get(
    "/invites/:token",
    rateLimit({ windowMs: 60_000, max: 30 }),
    wrap(async (req, res) => {
      const inv = await findInvite(req.params.token);
      if (!inv) return notFound(res, "This invite link is not valid");
      const org = await store.organization(inv.organizationId);
      res.setHeader("Cache-Control", "no-store");
      res.json({ invite: { email: inv.email, role: inv.role, roleLabel: ROLE_LABEL[inv.role], organisation: org?.name ?? "", invitedByName: inv.invitedByName, expiresAt: inv.expiresAt, status: inviteStatus(inv) } });
    })
  );

  r.post(
    "/invites/:token/accept",
    rateLimit({ windowMs: 60_000, max: 10 }),
    wrap(async (req, res) => {
      const inv = await findInvite(req.params.token);
      if (!inv) return notFound(res, "This invite link is not valid");
      const status = inviteStatus(inv);
      if (status !== "pending") {
        const msg = status === "accepted" ? "This invite was already used — please sign in." : status === "expired" ? "This invite has expired. Ask your admin for a new one." : "This invite was cancelled. Ask your admin for a new one.";
        return res.status(410).json({ error: { code: status, message: msg } });
      }
      const check = checkMember({ ...req.body, email: inv.email, role: inv.role }, inv.role);
      if (!check.ok) return res.status(422).json({ error: { code: "invalid", message: Object.values(check.errors)[0], fields: check.errors } });
      if (await store.userByEmail(inv.email)) return res.status(409).json({ error: { code: "duplicate", message: "This e-mail already has an account — please sign in." } });
      const user = await store.createUser({ email: inv.email, name: check.value.name, role: inv.role, organizationId: inv.organizationId, passwordHash: await hashPassword(check.value.password) });
      await store.updateInvite(inv.id, { acceptedAt: new Date() });
      await store.touchLogin(user.id);
      const org = await store.organization(inv.organizationId);
      await audit(store, req, { action: "invite.accept", entity: "user", entityId: user.id, organizationId: inv.organizationId, summary: `${user.name} joined ${org?.name ?? "the company"} as ${ROLE_LABEL[inv.role]}` }, { id: user.id, email: user.email, name: user.name, org: inv.organizationId });
      const token = signSession({ sub: user.id, email: user.email, role: user.role, org: user.organizationId });
      res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200${secure ? "; Secure" : ""}`);
      res.status(201).json({ token, user: { ...user, organizationName: org?.name ?? null } });
    })
  );

  /* ───────────── project settings ───────────── */
  async function ownProject(req: Request, res: Response) {
    const p = await store.getProject(req.params.id);
    if (!p || !canSeeOrg(req.session!, p.organizationId)) {
      notFound(res, "Project not found");
      return null;
    }
    return p;
  }

  r.get(
    "/admin/projects/:id/settings",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      res.json({ settings: settingsOf(p), options: { languages: LANGUAGES, currencies: CURRENCIES }, publish: { published: p.published, previewToken: p.previewToken } });
    })
  );

  r.patch(
    "/admin/projects/:id/settings",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const before = settingsOf(p);
      const check = checkSettings(req.body ?? {}, before);
      if (!check.ok) return res.status(422).json({ error: { code: "invalid", message: Object.values(check.errors)[0], fields: check.errors } });
      const next = check.value;
      if (next.slug !== before.slug && (await store.slugTaken(next.slug, p.id))) return res.status(409).json({ error: { code: "duplicate", message: "Another project already uses this link", fields: { slug: "Already used" } } });
      if (next.name !== before.name && (await store.nameTaken(next.name, p.id))) return res.status(409).json({ error: { code: "duplicate", message: "A project with this name already exists", fields: { name: "Already used" } } });
      const saved = await store.updateProjectSettings(p.id, next);
      const flat = (x: ProjectSettings) => ({ name: x.name, link: x.slug, currency: x.currency, languages: x.languages.join("+"), "main language": x.defaultLanguage, "show prices": x.showPrices ? "yes" : "no", ...Object.fromEntries(Object.entries(x.contact).map(([k, v]) => [`contact ${k}`, v])) });
      const diff = describeChanges(flat(before), flat(next), Object.keys(flat(next)));
      if (diff) await audit(store, req, { action: "project.settings", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${next.name}: ${diff}`, details: { before, after: next } });
      hooks.onProjectChanged?.(before.slug);
      if (next.slug !== before.slug) hooks.onProjectChanged?.(next.slug);
      res.json({ settings: settingsOf(saved) });
    })
  );

  /* ───────────── audit log ───────────── */
  r.get(
    "/admin/audit",
    requirePermission("audit:read"),
    wrap(async (req, res) => {
      const s = req.session!;
      const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50)));
      const before = req.query.before ? new Date(String(req.query.before)) : undefined;
      const action = String(req.query.action ?? "") || undefined;
      const scope = orgScope(s);
      const entries = await store.listAudit({
        ...scope,
        ...(s.role === "SUPER_ADMIN" && req.query.organizationId ? { organizationId: String(req.query.organizationId) } : {}),
        action: action && AUDIT_ACTIONS[action] ? action : undefined,
        q: String(req.query.q ?? "").trim().slice(0, 80) || undefined,
        before: before && !Number.isNaN(before.getTime()) ? before : undefined,
        limit: limit + 1,
      });
      const more = entries.length > limit;
      const page = entries.slice(0, limit);
      res.setHeader("Cache-Control", "no-store");
      res.json({ entries: page, next: more ? page[page.length - 1].createdAt : null, actions: AUDIT_ACTIONS });
    })
  );

  return r;
}
