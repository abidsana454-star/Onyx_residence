import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "./password.js";
import type { Role } from "./token.js";
import type { Hotspot, ProjectInput, Visibility } from "../projects/validate.js";
import { DEFAULT_SETTINGS, type Contact, type ProjectSettings } from "../projects/settings.js";
import { jsonFile } from "../lib/jsonFile.js";
import { DEFAULT_BRANDING, DEFAULT_NOTIFICATIONS, type Branding, type ContentMap, type Notifications } from "../projects/extras.js";
import { DEFAULT_SITE, siteConfig, siteOf, type SiteSettings } from "../projects/site.js";
import { DEFAULT_AUTOMATION, automationOf, type Automation } from "../projects/automation.js";

export type UserRec = { id: string; email: string; name: string; role: Role; organizationId: string | null; passwordHash: string };
/** User without the password hash (Team page). */
export type MemberRec = { id: string; email: string; name: string; role: Role; organizationId: string | null; createdAt: Date; lastLoginAt: Date | null };
export type LeadStatus = "NEW" | "CONTACTED" | "WON" | "LOST";
export type LeadRec = {
  id: string; projectId: string; organizationId: string | null; unitId: string | null; unitCode: string | null;
  name: string; phone: string; email: string | null; message: string | null; source: string; status: LeadStatus; createdAt: Date;
  /** sales agent the lead is assigned to (week 26) */
  assigneeId: string | null; noteCount: number; updatedAt: Date;
};
export type LeadNoteRec = { id: string; leadId: string; authorId: string | null; authorName: string; text: string; createdAt: Date };
export type ProjectRef = { id: string; name: string; organizationId: string | null; visibility: Visibility; published: boolean; previewToken: string | null };
/** Week 26–27 project extras: publishing, branding, content per language, lead notifications. */
export type ProjectExtras = { published: boolean; previewToken: string | null; branding: Branding; content: ContentMap; notifications: Notifications; site: SiteSettings; automation: Automation };
export type OrgRec = { id: string; name: string; slug: string };
/** Organisation row for the super admin's Organisations page. */
export type OrgSummary = OrgRec & { createdAt: Date; users: number; projects: number; pendingInvites: number };
export type ProjectRec = {
  id: string; slug: string; name: string; city: string | null; tagline: string | null; heroImageUrl: string | null;
  floors: number; hotspots: Hotspot[]; organizationId: string | null; visibility: Visibility; createdAt: Date; updatedAt: Date;
  /* settings */
  currency: string; languages: string[]; defaultLanguage: string; showPrices: boolean; contact: Contact;
} & ProjectExtras;

/** Invitation to join an organisation. The store only ever sees the token's hash. */
export type InviteRec = {
  id: string; organizationId: string; email: string; role: Role; tokenHash: string;
  invitedById: string | null; invitedByName: string | null;
  expiresAt: Date; acceptedAt: Date | null; revokedAt: Date | null; createdAt: Date;
};
/** One line of the audit log: who changed what, and when. */
export type AuditRec = {
  id: string; organizationId: string | null; actorId: string | null; actorEmail: string; actorName: string | null;
  action: string; entity: string; entityId: string | null; summary: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  details: Record<string, any> | null; createdAt: Date;
};
export type AuditQuery = { organizationId?: string; action?: string; entity?: string; q?: string; before?: Date; limit: number };

export type FileKind = "MODEL" | "PANORAMA" | "PLAN" | "FRAME" | "OTHER";
export type FileStatus = "UPLOADING" | "READY";
/** A big project file (3D model, 360° panorama, plan). The bytes live in storage; this is the record. */
export type FileRec = {
  id: string; projectId: string; organizationId: string | null; kind: FileKind; name: string; contentType: string;
  size: number; key: string; status: FileStatus; uploadId: string | null; partSize: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meta: Record<string, any>; createdAt: Date; updatedAt: Date;
};

/** Users, leads and project lookups — Prisma in production, memory for demos / tests. */
export interface AdminStore {
  userByEmail(email: string): Promise<UserRec | null>;
  touchLogin(id: string): Promise<void>;
  /* organisations + members (sign-up, Team page) */
  createOrganization(name: string, slug: string): Promise<{ id: string; name: string }>;
  orgSlugTaken(slug: string): Promise<boolean>;
  organizationName(id: string): Promise<string | null>;
  organization(id: string): Promise<OrgRec | null>;
  orgBySlug(slug: string): Promise<OrgRec | null>;
  createUser(u: Omit<UserRec, "id">): Promise<MemberRec>;
  listMembers(where: { organizationId?: string }): Promise<MemberRec[]>;
  getUser(id: string): Promise<MemberRec | null>;
  deleteUser(id: string): Promise<void>;
  projectBySlug(slug: string): Promise<ProjectRef | null>;
  unitCode(projectId: string, unitId: string): Promise<string | null>;
  createLead(l: Omit<LeadRec, "id" | "createdAt" | "status" | "assigneeId" | "noteCount" | "updatedAt"> & { assigneeId?: string | null }): Promise<LeadRec>;
  listLeads(where: { organizationId?: string }, limit: number): Promise<LeadRec[]>;
  getLead(id: string): Promise<LeadRec | null>;
  setLeadStatus(id: string, status: LeadStatus): Promise<LeadRec>;
  assignLead(id: string, userId: string | null): Promise<LeadRec>;
  addLeadNote(n: Omit<LeadNoteRec, "id" | "createdAt">): Promise<LeadNoteRec>;
  listLeadNotes(leadId: string): Promise<LeadNoteRec[]>;
  /** P11 privacy: remove one lead and its notes (delete-on-request). */
  deleteLead(id: string): Promise<void>;
  /** P11 privacy: remove every lead created before `cutoff` (retention); returns how many went. */
  purgeLeadsBefore(cutoff: Date): Promise<number>;
  /* projects (admin panel) */
  listProjects(where: { organizationId?: string }): Promise<ProjectRec[]>;
  getProject(id: string): Promise<ProjectRec | null>;
  slugTaken(slug: string, exceptId?: string): Promise<boolean>;
  nameTaken(name: string, exceptId?: string): Promise<boolean>;
  createProject(p: ProjectInput & { slug: string; organizationId: string | null }): Promise<ProjectRec>;
  updateProject(id: string, p: ProjectInput): Promise<ProjectRec>;
  deleteProject(id: string): Promise<void>;
  /* big files (uploads) */
  createFile(f: Omit<FileRec, "createdAt" | "updatedAt">): Promise<FileRec>;
  getFile(id: string): Promise<FileRec | null>;
  updateFile(id: string, patch: Partial<Omit<FileRec, "id" | "createdAt">>): Promise<FileRec>;
  listFiles(where: { projectId: string; kind?: FileKind; status?: FileStatus }): Promise<FileRec[]>;
  deleteFile(id: string): Promise<void>;
  /* organisations (super admin) */
  listOrganizations(): Promise<OrgSummary[]>;
  /* project settings */
  updateProjectSettings(id: string, s: ProjectSettings): Promise<ProjectRec>;
  updateProjectExtras(id: string, patch: Partial<ProjectExtras>): Promise<ProjectRec>;
  projectByPreviewToken(token: string): Promise<ProjectRec | null>;
  /** P8: the project served on this host (its subdomain under SITE_ROOT_DOMAIN, or one of its custom domains). */
  projectByHost(host: string): Promise<ProjectRec | null>;
  /* invites */
  createInvite(i: Omit<InviteRec, "id" | "createdAt" | "acceptedAt" | "revokedAt">): Promise<InviteRec>;
  listInvites(where: { organizationId?: string }): Promise<InviteRec[]>;
  getInvite(id: string): Promise<InviteRec | null>;
  inviteByTokenHash(hash: string): Promise<InviteRec | null>;
  updateInvite(id: string, patch: { acceptedAt?: Date; revokedAt?: Date }): Promise<InviteRec>;
  /* audit log */
  addAudit(e: Omit<AuditRec, "id" | "createdAt">): Promise<AuditRec>;
  listAudit(q: AuditQuery): Promise<AuditRec[]>;
}

const MEMBER_FIELDS = { id: true, email: true, name: true, role: true, organizationId: true, createdAt: true, lastLoginAt: true } as const;

const PROJECT_FIELDS = {
  id: true, slug: true, name: true, city: true, tagline: true, heroImageUrl: true,
  floors: true, hotspots: true, organizationId: true, visibility: true, createdAt: true, updatedAt: true,
  currency: true, languages: true, defaultLanguage: true, showPrices: true,
  contactName: true, contactPhone: true, contactWhatsapp: true, contactEmail: true, contactAddress: true,
  published: true, previewToken: true, branding: true, content: true, notifications: true, site: true, automation: true,
} as const;
/** DB row → ProjectRec (contact columns folded into one object). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toProject = (p: any): ProjectRec => {
  const { contactName, contactPhone, contactWhatsapp, contactEmail, contactAddress, ...rest } = p;
  return {
    ...rest,
    hotspots: Array.isArray(p.hotspots) ? (p.hotspots as Hotspot[]) : [],
    currency: p.currency ?? DEFAULT_SETTINGS.currency,
    languages: Array.isArray(p.languages) && p.languages.length ? p.languages : DEFAULT_SETTINGS.languages,
    defaultLanguage: p.defaultLanguage ?? DEFAULT_SETTINGS.defaultLanguage,
    showPrices: p.showPrices ?? true,
    contact: { name: contactName ?? null, phone: contactPhone ?? null, whatsapp: contactWhatsapp ?? null, email: contactEmail ?? null, address: contactAddress ?? null },
    published: p.published ?? true,
    previewToken: p.previewToken ?? null,
    branding: { ...DEFAULT_BRANDING, ...(p.branding && typeof p.branding === "object" ? p.branding : {}) },
    content: p.content && typeof p.content === "object" ? p.content : {},
    notifications: { ...DEFAULT_NOTIFICATIONS, ...(p.notifications && typeof p.notifications === "object" ? p.notifications : {}) },
    site: siteOf(p.site),
    automation: automationOf(p.automation),
  };
};
const DEFAULT_EXTRAS = (): ProjectExtras => ({ published: true, previewToken: null, branding: { ...DEFAULT_BRANDING }, content: {}, notifications: { ...DEFAULT_NOTIFICATIONS, emails: [], memberIds: [] }, site: DEFAULT_SITE(), automation: DEFAULT_AUTOMATION() });
const settingsColumns = (s: ProjectSettings) => ({
  name: s.name, slug: s.slug, currency: s.currency, languages: s.languages, defaultLanguage: s.defaultLanguage, showPrices: s.showPrices,
  contactName: s.contact.name, contactPhone: s.contact.phone, contactWhatsapp: s.contact.whatsapp, contactEmail: s.contact.email, contactAddress: s.contact.address,
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toAudit = (a: any): AuditRec => ({ ...a, details: a.details && typeof a.details === "object" ? a.details : null });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toFile = (f: any): FileRec => ({ ...f, size: Number(f.size), meta: f.meta && typeof f.meta === "object" ? f.meta : {} });

export function createPrismaAdminStore(db: PrismaClient): AdminStore {
  // Models added in the admin-panel migration (Invite, AuditLog, settings columns). Typed loosely so the backend
  // still compiles against a Prisma client generated before that migration; run `npx prisma generate` after pulling.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const x = db as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const map = (l: any): LeadRec => {
    const { unit, project, _count, ...rest } = l;
    return { ...rest, assigneeId: l.assigneeId ?? null, updatedAt: l.updatedAt ?? l.createdAt, noteCount: _count?.notes ?? 0, unitCode: unit?.code ?? null, organizationId: project?.organizationId ?? null };
  };
  const inc = { unit: { select: { code: true } }, project: { select: { organizationId: true } }, _count: { select: { notes: true } } };
  return {
    userByEmail: (email) => db.user.findUnique({ where: { email: email.toLowerCase() } }) as Promise<UserRec | null>,
    touchLogin: async (id) => void (await db.user.update({ where: { id }, data: { lastLoginAt: new Date() } })),
    createOrganization: (name, slug) => db.organization.create({ data: { name, slug }, select: { id: true, name: true } }),
    orgSlugTaken: async (slug) => !!(await db.organization.findUnique({ where: { slug }, select: { id: true } })),
    organizationName: async (id) => (await db.organization.findUnique({ where: { id }, select: { name: true } }))?.name ?? null,
    organization: (id) => db.organization.findUnique({ where: { id }, select: { id: true, name: true, slug: true } }),
    orgBySlug: (slug) => db.organization.findUnique({ where: { slug }, select: { id: true, name: true, slug: true } }),
    createUser: (u) => db.user.create({ data: { ...u, email: u.email.toLowerCase() }, select: MEMBER_FIELDS }) as Promise<MemberRec>,
    listMembers: (where) => db.user.findMany({ where, orderBy: { createdAt: "asc" }, select: MEMBER_FIELDS }) as Promise<MemberRec[]>,
    getUser: (id) => db.user.findUnique({ where: { id }, select: MEMBER_FIELDS }) as Promise<MemberRec | null>,
    deleteUser: async (id) => void (await db.user.delete({ where: { id } })),
    projectBySlug: async (slug) => {
      const p = await x.project.findUnique({ where: { slug }, select: { id: true, name: true, organizationId: true, visibility: true, published: true, previewToken: true } });
      return p ? { ...p, published: p.published ?? true, previewToken: p.previewToken ?? null } : null;
    },
    unitCode: async (projectId, unitId) =>
      (await db.unit.findFirst({ where: { id: unitId, building: { projectId } }, select: { code: true } }))?.code ?? null,
    createLead: async (l) => {
      const { organizationId: _o, unitCode: _c, ...data } = l;
      return map(await x.lead.create({ data, include: inc }));
    },
    listLeads: async (where, limit) =>
      (await db.lead.findMany({ where: where.organizationId ? { project: { organizationId: where.organizationId } } : {}, orderBy: { createdAt: "desc" }, take: limit, include: inc })).map(map),
    getLead: async (id) => {
      const l = await db.lead.findUnique({ where: { id }, include: inc });
      return l ? map(l) : null;
    },
    setLeadStatus: async (id, status) => map(await x.lead.update({ where: { id }, data: { status }, include: inc })),
    assignLead: async (id, userId) => map(await x.lead.update({ where: { id }, data: { assigneeId: userId }, include: inc })),
    addLeadNote: async (n) => {
      const note = await x.leadNote.create({ data: n });
      await x.lead.update({ where: { id: n.leadId }, data: { updatedAt: new Date() } });
      return note;
    },
    listLeadNotes: (leadId) => x.leadNote.findMany({ where: { leadId }, orderBy: { createdAt: "asc" } }),
    deleteLead: async (id) => {
      await x.lead.delete({ where: { id } }); // notes go with it (onDelete: Cascade)
    },
    purgeLeadsBefore: async (cutoff) => (await x.lead.deleteMany({ where: { createdAt: { lt: cutoff } } })).count,
    listProjects: async (where) =>
      (await db.project.findMany({ where, orderBy: { createdAt: "asc" }, select: PROJECT_FIELDS })).map(toProject),
    getProject: async (id) => {
      const p = await db.project.findUnique({ where: { id }, select: PROJECT_FIELDS });
      return p ? toProject(p) : null;
    },
    slugTaken: async (slug, exceptId) => !!(await db.project.findFirst({ where: { slug, ...(exceptId ? { NOT: { id: exceptId } } : {}) }, select: { id: true } })),
    nameTaken: async (name, exceptId) =>
      !!(await db.project.findFirst({ where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}) }, select: { id: true } })),
    createProject: async (p) => toProject(await db.project.create({ data: { ...p, hotspots: p.hotspots }, select: PROJECT_FIELDS })),
    updateProject: async (id, p) => toProject(await db.project.update({ where: { id }, data: { ...p, hotspots: p.hotspots }, select: PROJECT_FIELDS })),
    deleteProject: async (id) => void (await db.project.delete({ where: { id } })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    createFile: async (f) => toFile(await db.projectFile.create({ data: { ...f, size: BigInt(f.size) } as any })),
    getFile: async (id) => {
      const f = await db.projectFile.findUnique({ where: { id } });
      return f ? toFile(f) : null;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    updateFile: async (id, patch) => toFile(await db.projectFile.update({ where: { id }, data: { ...patch, ...(patch.size !== undefined ? { size: BigInt(patch.size) } : {}) } as any })),
    listFiles: async (where) => (await db.projectFile.findMany({ where, orderBy: { createdAt: "asc" } })).map(toFile),
    deleteFile: async (id) => void (await db.projectFile.delete({ where: { id } })),
    listOrganizations: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rows: any[] = await (x.organization as any).findMany({
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, slug: true, createdAt: true, _count: { select: { users: true, projects: true } } },
      });
      const pending = await x.invite.groupBy({ by: ["organizationId"], where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } }, _count: { _all: true } });
      const p = new Map<string, number>(pending.map((r: { organizationId: string; _count: { _all: number } }) => [r.organizationId, r._count._all]));
      return rows.map((o) => ({ id: o.id, name: o.name, slug: o.slug, createdAt: o.createdAt, users: o._count.users, projects: o._count.projects, pendingInvites: p.get(o.id) ?? 0 }));
    },
    updateProjectSettings: async (id, st) => toProject(await x.project.update({ where: { id }, data: settingsColumns(st), select: PROJECT_FIELDS })),
    updateProjectExtras: async (id, patch) => {
      // branding also fills the old columns the public API reads (logoUrl, primaryColor, accentColor)
      const brandCols = patch.branding ? { logoUrl: patch.branding.logoUrl, primaryColor: patch.branding.primaryColor, accentColor: patch.branding.accentColor } : {};
      // site: the subdomain and custom domains also go into their own unique columns / table so two projects can't share one
      const siteCols = patch.site
        ? {
            subdomain: patch.site.subdomain,
            domains: { deleteMany: {}, create: patch.site.domains.map((d) => ({ host: d.host, status: d.status.toUpperCase(), checkedAt: d.checkedAt ? new Date(d.checkedAt) : null, message: d.message })) },
          }
        : {};
      return toProject(await x.project.update({ where: { id }, data: { ...patch, ...brandCols, ...siteCols }, select: PROJECT_FIELDS }));
    },
    projectByPreviewToken: async (token) => {
      const p = await x.project.findUnique({ where: { previewToken: token }, select: PROJECT_FIELDS });
      return p ? toProject(p) : null;
    },
    projectByHost: async (host) => {
      const { root } = siteConfig();
      const sub = host.endsWith(`.${root}`) ? host.slice(0, -root.length - 1) : null;
      if (sub && !sub.includes(".")) {
        const p = await x.project.findUnique({ where: { subdomain: sub }, select: PROJECT_FIELDS });
        if (p) return toProject(p);
      }
      const d = await x.projectDomain.findUnique({ where: { host }, select: { project: { select: PROJECT_FIELDS } } });
      return d ? toProject(d.project) : null;
    },
    createInvite: (i) => x.invite.create({ data: i }),
    listInvites: (where) => x.invite.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 }),
    getInvite: (id) => x.invite.findUnique({ where: { id } }),
    inviteByTokenHash: (tokenHash) => x.invite.findUnique({ where: { tokenHash } }),
    updateInvite: (id, patch) => x.invite.update({ where: { id }, data: patch }),
    addAudit: async (e) => toAudit(await x.auditLog.create({ data: { ...e, details: e.details ?? undefined } })),
    listAudit: async (q) =>
      (
        await x.auditLog.findMany({
          where: {
            ...(q.organizationId ? { organizationId: q.organizationId } : {}),
            ...(q.action ? { action: q.action } : {}),
            ...(q.entity ? { entity: q.entity } : {}),
            ...(q.before ? { createdAt: { lt: q.before } } : {}),
            ...(q.q ? { OR: [{ summary: { contains: q.q, mode: "insensitive" } }, { actorEmail: { contains: q.q, mode: "insensitive" } }, { entityId: { contains: q.q } }] } : {}),
          },
          orderBy: { createdAt: "desc" },
          take: q.limit,
        })
      ).map(toAudit),
  };
}

/**
 * Memory store for PUBLIC_API_SOURCE=memory. Seeds one organisation, the demo project and a super admin from
 * SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (defaults: admin@onyxrenders.com / Onyx@Admin2026 — demo only).
 */
/** A project to start with. `organization` = a client company (privacy: its members only see their own projects). */
export type SeedProject = {
  id: string; slug: string; name: string;
  city?: string | null; tagline?: string | null; heroImageUrl?: string | null; floors?: number; published?: boolean; currency?: string;
  organization?: { id: string; name: string; slug: string };
};

export async function createMemoryAdminStore(
  projects: SeedProject[],
  unitCodes: Map<string, string> = new Map(),
  /** projectsFile: keep project settings, content, branding, domains… across restarts (STORAGE_DIR/projects.json) */
  opts: { auditFile?: string | null; projectsFile?: string | null; filesFile?: string | null } = {}
): Promise<AdminStore> {
  const org = "org_demo";
  const orgs: (OrgRec & { createdAt: Date })[] = [{ id: org, name: "Onyx Renders", slug: "onyx-renders", createdAt: new Date() }];
  for (const p of projects) if (p.organization && !orgs.some((o) => o.id === p.organization!.id)) orgs.push({ ...p.organization, createdAt: new Date() });
  const invites: InviteRec[] = [];
  // the audit log survives restarts in memory mode (STORAGE_DIR/audit-log.json); everything else here is demo data
  const auditDoc = jsonFile<{ entries: AuditRec[] }>(opts.auditFile ?? null, () => ({ entries: [] }));
  const audit = auditDoc.get().entries.map((e) => ({ ...e, createdAt: new Date(e.createdAt) }));
  let an = audit.length;
  const created = new Map<string, { createdAt: Date; lastLoginAt: Date | null }>();
  const users: UserRec[] = [
    {
      id: "usr_admin",
      email: (process.env.SEED_ADMIN_EMAIL || "admin@onyxrenders.com").toLowerCase(),
      name: "Onyx Renders Admin",
      role: "SUPER_ADMIN",
      organizationId: org,
      // `||` so an empty SEED_ADMIN_PASSWORD= line in .env still falls back to the demo password
      passwordHash: await hashPassword(process.env.SEED_ADMIN_PASSWORD || "Onyx@Admin2026"),
    },
  ];
  const leads: LeadRec[] = [];
  // memory mode: upload records survive a restart too (STORAGE_DIR/files.json) — otherwise stored files look "unused"
  const filesDoc = jsonFile<{ files: FileRec[] }>(opts.filesFile ?? null, () => ({ files: [] }));
  const files: FileRec[] = filesDoc.get().files.map((f) => ({ ...f, createdAt: new Date(f.createdAt), updatedAt: new Date(f.updatedAt) }));
  const persistFiles = () => {
    filesDoc.get().files = files;
    filesDoc.save();
  };
  let n = 0;
  const now = new Date();
  const projectRecs: ProjectRec[] = projects.map((p) => ({
    id: p.id, slug: p.slug, name: p.name, city: p.city ?? null, tagline: p.tagline ?? null, heroImageUrl: p.heroImageUrl ?? null,
    floors: p.floors ?? 6, hotspots: [], organizationId: p.organization?.id ?? org, visibility: "PUBLIC", createdAt: now, updatedAt: now,
    ...DEFAULT_SETTINGS, contact: { ...DEFAULT_SETTINGS.contact }, ...DEFAULT_EXTRAS(),
    ...(p.published === false ? { published: false } : {}),
    ...(p.currency ? { currency: p.currency } : {}),
  }));
  // memory mode: what admins changed on a project (name, settings, content, branding, domains…) survives a restart
  const projectsDoc = jsonFile<{ projects: ProjectRec[] }>(opts.projectsFile ?? null, () => ({ projects: [] }));
  for (const saved of projectsDoc.get().projects) {
    const rec = { ...saved, createdAt: new Date(saved.createdAt), updatedAt: new Date(saved.updatedAt) } as ProjectRec;
    const i = projectRecs.findIndex((p) => p.id === rec.id);
    if (i >= 0) projectRecs[i] = { ...projectRecs[i], ...rec, site: siteOf(rec.site), automation: automationOf(rec.automation) };
    else projectRecs.push({ ...DEFAULT_SETTINGS, ...DEFAULT_EXTRAS(), ...rec, site: siteOf(rec.site), automation: automationOf(rec.automation) });
  }
  const persistProjects = () => {
    projectsDoc.get().projects = structuredClone(projectRecs);
    projectsDoc.save();
  };
  const notes: LeadNoteRec[] = [];
  let pn = 0;
  const member = (u: UserRec): MemberRec => ({
    id: u.id, email: u.email, name: u.name, role: u.role, organizationId: u.organizationId,
    createdAt: created.get(u.id)?.createdAt ?? now, lastLoginAt: created.get(u.id)?.lastLoginAt ?? null,
  });
  return {
    userByEmail: async (email) => users.find((u) => u.email === email.toLowerCase()) ?? null,
    touchLogin: async (id) => {
      const m = created.get(id);
      created.set(id, { createdAt: m?.createdAt ?? now, lastLoginAt: new Date() });
    },
    createOrganization: async (name, slug) => {
      const o = { id: `org_${orgs.length + 1}_${Date.now().toString(36)}`, name, slug, createdAt: new Date() };
      orgs.push(o);
      return { id: o.id, name: o.name };
    },
    orgSlugTaken: async (slug) => orgs.some((o) => o.slug === slug),
    organizationName: async (id) => orgs.find((o) => o.id === id)?.name ?? null,
    organization: async (id) => {
      const o = orgs.find((x) => x.id === id);
      return o ? { id: o.id, name: o.name, slug: o.slug } : null;
    },
    orgBySlug: async (slug) => {
      const o = orgs.find((x) => x.slug === slug);
      return o ? { id: o.id, name: o.name, slug: o.slug } : null;
    },
    createUser: async (u) => {
      const rec: UserRec = { ...u, email: u.email.toLowerCase(), id: `usr_${users.length + 1}_${Date.now().toString(36)}` };
      users.push(rec);
      created.set(rec.id, { createdAt: new Date(), lastLoginAt: null });
      return member(rec);
    },
    listMembers: async (where) => users.filter((u) => !where.organizationId || u.organizationId === where.organizationId).map(member),
    getUser: async (id) => {
      const u = users.find((x) => x.id === id);
      return u ? member(u) : null;
    },
    deleteUser: async (id) => {
      const i = users.findIndex((x) => x.id === id);
      if (i >= 0) users.splice(i, 1);
    },
    projectBySlug: async (slug) => {
      const p = projectRecs.find((x) => x.slug === slug);
      return p ? { id: p.id, name: p.name, organizationId: p.organizationId, visibility: p.visibility, published: p.published, previewToken: p.previewToken } : null;
    },
    unitCode: async (_p, unitId) => unitCodes.get(unitId) ?? null,
    createLead: async (l) => {
      const t = new Date();
      const rec: LeadRec = { ...l, assigneeId: l.assigneeId ?? null, noteCount: 0, id: `lead_${++n}`, status: "NEW", createdAt: t, updatedAt: t };
      leads.unshift(rec);
      return rec;
    },
    listLeads: async (where, limit) => leads.filter((l) => !where.organizationId || l.organizationId === where.organizationId).slice(0, limit),
    getLead: async (id) => leads.find((l) => l.id === id) ?? null,
    setLeadStatus: async (id, status) => {
      const l = leads.find((x) => x.id === id);
      if (!l) throw new Error("not found");
      l.status = status;
      l.updatedAt = new Date();
      return l;
    },
    assignLead: async (id, userId) => {
      const l = leads.find((x) => x.id === id);
      if (!l) throw new Error("not found");
      l.assigneeId = userId;
      l.updatedAt = new Date();
      return l;
    },
    addLeadNote: async (nt) => {
      const rec: LeadNoteRec = { ...nt, id: `note_${notes.length + 1}_${Date.now().toString(36)}`, createdAt: new Date() };
      notes.push(rec);
      const l = leads.find((x) => x.id === nt.leadId);
      if (l) (l.noteCount++, (l.updatedAt = rec.createdAt));
      return rec;
    },
    listLeadNotes: async (leadId) => notes.filter((x) => x.leadId === leadId),
    deleteLead: async (id) => {
      const i = leads.findIndex((l) => l.id === id);
      if (i >= 0) leads.splice(i, 1);
      for (let k = notes.length - 1; k >= 0; k--) if (notes[k].leadId === id) notes.splice(k, 1);
    },
    purgeLeadsBefore: async (cutoff) => {
      const gone = new Set(leads.filter((l) => l.createdAt < cutoff).map((l) => l.id));
      for (let k = leads.length - 1; k >= 0; k--) if (gone.has(leads[k].id)) leads.splice(k, 1);
      for (let k = notes.length - 1; k >= 0; k--) if (gone.has(notes[k].leadId)) notes.splice(k, 1);
      return gone.size;
    },
    listProjects: async (where) => projectRecs.filter((p) => !where.organizationId || p.organizationId === where.organizationId),
    getProject: async (id) => projectRecs.find((p) => p.id === id) ?? null,
    slugTaken: async (slug, exceptId) => projectRecs.some((p) => p.slug === slug && p.id !== exceptId),
    nameTaken: async (name, exceptId) => projectRecs.some((p) => p.name.toLowerCase() === name.toLowerCase() && p.id !== exceptId),
    createProject: async (p) => {
      const t = new Date();
      const rec: ProjectRec = { ...DEFAULT_SETTINGS, contact: { ...DEFAULT_SETTINGS.contact }, ...DEFAULT_EXTRAS(), ...p, id: `prj_${++pn}_${t.getTime().toString(36)}`, createdAt: t, updatedAt: t };
      projectRecs.push(rec);
      persistProjects();
      return rec;
    },
    updateProject: async (id, p) => {
      const rec = projectRecs.find((x) => x.id === id);
      if (!rec) throw new Error("not found");
      Object.assign(rec, p, { updatedAt: new Date() });
      persistProjects();
      return rec;
    },
    deleteProject: async (id) => {
      const i = projectRecs.findIndex((x) => x.id === id);
      if (i >= 0) projectRecs.splice(i, 1);
      persistProjects();
      for (let j = leads.length - 1; j >= 0; j--) if (leads[j].projectId === id) leads.splice(j, 1);
      for (let j = files.length - 1; j >= 0; j--) if (files[j].projectId === id) files.splice(j, 1);
      persistFiles();
    },
    createFile: async (f) => {
      const t = new Date();
      const rec: FileRec = { ...f, createdAt: t, updatedAt: t };
      files.push(rec);
      persistFiles();
      return rec;
    },
    getFile: async (id) => files.find((f) => f.id === id) ?? null,
    updateFile: async (id, patch) => {
      const rec = files.find((f) => f.id === id);
      if (!rec) throw new Error("not found");
      Object.assign(rec, patch, { updatedAt: new Date() });
      persistFiles();
      return rec;
    },
    listFiles: async (where) =>
      files.filter((f) => f.projectId === where.projectId && (!where.kind || f.kind === where.kind) && (!where.status || f.status === where.status)),
    deleteFile: async (id) => {
      const i = files.findIndex((f) => f.id === id);
      if (i >= 0) files.splice(i, 1);
      persistFiles();
    },
    listOrganizations: async () => {
      const t = new Date();
      return orgs.map((o) => ({
        id: o.id, name: o.name, slug: o.slug, createdAt: o.createdAt,
        users: users.filter((u) => u.organizationId === o.id).length,
        projects: projectRecs.filter((p) => p.organizationId === o.id).length,
        pendingInvites: invites.filter((i) => i.organizationId === o.id && !i.acceptedAt && !i.revokedAt && i.expiresAt > t).length,
      }));
    },
    updateProjectSettings: async (id, st) => {
      const rec = projectRecs.find((x) => x.id === id);
      if (!rec) throw new Error("not found");
      Object.assign(rec, st, { contact: { ...st.contact }, updatedAt: new Date() });
      persistProjects();
      return rec;
    },
    updateProjectExtras: async (id, patch) => {
      const rec = projectRecs.find((x) => x.id === id);
      if (!rec) throw new Error("not found");
      Object.assign(rec, structuredClone(patch), { updatedAt: new Date() });
      persistProjects();
      return rec;
    },
    projectByPreviewToken: async (token) => projectRecs.find((p) => p.previewToken === token) ?? null,
    projectByHost: async (host) => {
      const { root } = siteConfig();
      const sub = host.endsWith(`.${root}`) ? host.slice(0, -root.length - 1) : null;
      return projectRecs.find((p) => (sub && p.site.subdomain === sub) || p.site.domains.some((d) => d.host === host)) ?? null;
    },
    createInvite: async (i) => {
      const rec: InviteRec = { ...i, id: `inv_${invites.length + 1}_${Date.now().toString(36)}`, createdAt: new Date(), acceptedAt: null, revokedAt: null };
      invites.unshift(rec);
      return rec;
    },
    listInvites: async (where) => invites.filter((i) => !where.organizationId || i.organizationId === where.organizationId),
    getInvite: async (id) => invites.find((i) => i.id === id) ?? null,
    inviteByTokenHash: async (hash) => invites.find((i) => i.tokenHash === hash) ?? null,
    updateInvite: async (id, patch) => {
      const rec = invites.find((i) => i.id === id);
      if (!rec) throw new Error("not found");
      Object.assign(rec, patch);
      return rec;
    },
    addAudit: async (e) => {
      const rec: AuditRec = { ...e, id: `aud_${++an}_${Date.now().toString(36)}`, createdAt: new Date() };
      audit.unshift(rec);
      if (audit.length > 5000) audit.length = 5000; // demo mode keeps the latest 5,000 entries
      auditDoc.get().entries = audit;
      auditDoc.save();
      return rec;
    },
    listAudit: async (q) => {
      const needle = q.q?.toLowerCase();
      return audit
        .filter(
          (a) =>
            (!q.organizationId || a.organizationId === q.organizationId) &&
            (!q.action || a.action === q.action) &&
            (!q.entity || a.entity === q.entity) &&
            (!q.before || a.createdAt < q.before) &&
            (!needle || a.summary.toLowerCase().includes(needle) || a.actorEmail.includes(needle) || (a.entityId ?? "").toLowerCase().includes(needle))
        )
        .slice(0, q.limit);
    },
  };
}
