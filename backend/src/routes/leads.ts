import { Router, type NextFunction, type Request, type Response } from "express";
import ExcelJS from "exceljs";
import { canSeeOrg, orgScope } from "../auth/access.js";
import { requirePermission } from "../auth/middleware.js";
import type { AdminStore, LeadRec, LeadStatus, MemberRec } from "../auth/store.js";
import { rateLimit } from "../security/middleware.js";
import { audit } from "../admin/audit.js";
import { sendLeadEmail } from "../leads/email.js";

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
export const LEAD_STATUSES: LeadStatus[] = ["NEW", "CONTACTED", "WON", "LOST"];
const LABEL: Record<LeadStatus, string> = { NEW: "New", CONTACTED: "Contacted", WON: "Won", LOST: "Lost" };
const isAdmin = (role: string) => role === "SUPER_ADMIN" || role === "CLIENT_ADMIN";

type Filters = { status?: LeadStatus; projectId?: string; assignee?: string; source?: string; q?: string; from?: Date; to?: Date };
function parseFilters(q: Record<string, unknown>, me: string): Filters {
  const status = LEAD_STATUSES.includes(String(q.status ?? "").toUpperCase() as LeadStatus) ? (String(q.status).toUpperCase() as LeadStatus) : undefined;
  const date = (v: unknown, end = false) => {
    const s = String(v ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
    const d = new Date(`${s}T${end ? "23:59:59.999" : "00:00:00"}`);
    return Number.isNaN(d.getTime()) ? undefined : d;
  };
  const assignee = String(q.assignee ?? "");
  return {
    status,
    projectId: String(q.projectId ?? "") || undefined,
    assignee: assignee === "me" ? me : assignee || undefined,
    source: String(q.source ?? "") || undefined,
    q: String(q.q ?? "").trim().toLowerCase().slice(0, 80) || undefined,
    from: date(q.from),
    to: date(q.to, true),
  };
}
const matches = (l: LeadRec, f: Filters) =>
  (!f.status || l.status === f.status) &&
  (!f.projectId || l.projectId === f.projectId) &&
  (!f.assignee || (f.assignee === "none" ? !l.assigneeId : l.assigneeId === f.assignee)) &&
  (!f.source || l.source === f.source) &&
  (!f.from || l.createdAt >= f.from) &&
  (!f.to || l.createdAt <= f.to) &&
  (!f.q || [l.name, l.phone, l.email ?? "", l.unitCode ?? "", l.message ?? ""].some((x) => x.toLowerCase().includes(f.q!)));

/**
 * Lead inbox (roadmap week 26): filters, status (new / contacted / won / lost), notes, assign an agent, CSV / Excel export.
 * Organisation-scoped — other companies' leads answer 404. Mounted at /api.
 */
export function leadsRouter(store: AdminStore) {
  const r = Router();

  async function context(req: Request) {
    const s = req.session!;
    const [leads, projects, members] = await Promise.all([store.listLeads(orgScope(s), 5000), store.listProjects(orgScope(s)), store.listMembers(orgScope(s))]);
    return { leads, projectName: new Map(projects.map((p) => [p.id, p.name])), members: new Map(members.map((m) => [m.id, m])) };
  }
  const leadJson = (l: LeadRec, projectName: Map<string, string>, members: Map<string, MemberRec>) => ({
    ...l, projectName: projectName.get(l.projectId) ?? "—", assigneeName: l.assigneeId ? members.get(l.assigneeId)?.name ?? "Former member" : null,
  });
  async function ownLead(req: Request, res: Response) {
    const lead = await store.getLead(req.params.id);
    // 404 (not 403) for other organisations' leads, so ids can't be probed
    if (!lead || !canSeeOrg(req.session!, lead.organizationId)) {
      res.status(404).json({ error: { code: "not_found", message: "Lead not found" } });
      return null;
    }
    return lead;
  }

  r.get(
    "/admin/leads",
    requirePermission("leads:read"),
    wrap(async (req, res) => {
      const { leads, projectName, members } = await context(req);
      const f = parseFilters(req.query as Record<string, unknown>, req.session!.sub);
      const rows = leads.filter((l) => matches(l, f));
      const pageSize = Math.min(200, Math.max(1, Number(req.query.limit ?? req.query.pageSize ?? 50)));
      const pages = Math.max(1, Math.ceil(rows.length / pageSize));
      const page = Math.min(pages, Math.max(1, Number(req.query.page ?? 1)));
      const counts = Object.fromEntries(LEAD_STATUSES.map((st) => [st, leads.filter((l) => matches(l, { ...f, status: st })).length]));
      res.setHeader("Cache-Control", "no-store");
      res.json({
        leads: rows.slice((page - 1) * pageSize, page * pageSize).map((l) => leadJson(l, projectName, members)),
        total: rows.length, page, pages, pageSize, counts,
        projects: [...projectName].map(([id, name]) => ({ id, name })),
        agents: [...members.values()].map((m) => ({ id: m.id, name: m.name, role: m.role })),
        sources: [...new Set(leads.map((l) => l.source))].sort(),
      });
    })
  );

  r.get(
    "/admin/leads/export",
    rateLimit({ windowMs: 60_000, max: 20 }),
    requirePermission("leads:read"),
    wrap(async (req, res) => {
      const { leads, projectName, members } = await context(req);
      const rows = leads.filter((l) => matches(l, parseFilters(req.query as Record<string, unknown>, req.session!.sub))).map((l) => leadJson(l, projectName, members));
      const cols = [
        ["Date", (l: ReturnType<typeof leadJson>) => l.createdAt.toISOString().replace("T", " ").slice(0, 16)],
        ["Name", (l: ReturnType<typeof leadJson>) => l.name],
        ["Phone", (l: ReturnType<typeof leadJson>) => l.phone],
        ["E-mail", (l: ReturnType<typeof leadJson>) => l.email ?? ""],
        ["Project", (l: ReturnType<typeof leadJson>) => l.projectName],
        ["Unit", (l: ReturnType<typeof leadJson>) => l.unitCode ?? ""],
        ["Status", (l: ReturnType<typeof leadJson>) => LABEL[l.status]],
        ["Assigned to", (l: ReturnType<typeof leadJson>) => l.assigneeName ?? ""],
        ["Source", (l: ReturnType<typeof leadJson>) => l.source],
        ["Notes", (l: ReturnType<typeof leadJson>) => l.noteCount],
        ["Message", (l: ReturnType<typeof leadJson>) => l.message ?? ""],
      ] as const;
      const stamp = new Date().toISOString().slice(0, 10);
      await audit(store, req, { action: "leads.export", entity: "lead", summary: `Downloaded ${rows.length} lead${rows.length === 1 ? "" : "s"} as ${req.query.format === "xlsx" ? "Excel" : "CSV"}` });
      res.setHeader("Cache-Control", "no-store");
      if (req.query.format === "xlsx") {
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet("Leads");
        ws.columns = cols.map(([h]) => ({ header: h, key: h, width: h === "Message" ? 50 : h === "Date" ? 17 : 18 }));
        ws.getRow(1).font = { bold: true };
        ws.views = [{ state: "frozen", ySplit: 1 }];
        for (const l of rows) ws.addRow(Object.fromEntries(cols.map(([h, fn]) => [h, fn(l)])));
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="leads-${stamp}.xlsx"`);
        return res.send(Buffer.from(await wb.xlsx.writeBuffer()));
      }
      // CSV: quoted, BOM so Excel opens Urdu / accents correctly; formula-looking cells are neutralised
      const cell = (v: string | number) => {
        const t = String(v);
        const safe = /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const csv = [cols.map(([h]) => cell(h)).join(","), ...rows.map((l) => cols.map(([, fn]) => cell(fn(l))).join(","))].join("\r\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="leads-${stamp}.csv"`);
      res.send("﻿" + csv);
    })
  );

  r.get(
    "/admin/leads/:id",
    requirePermission("leads:read"),
    wrap(async (req, res) => {
      const lead = await ownLead(req, res);
      if (!lead) return;
      const { projectName, members } = await context(req);
      res.setHeader("Cache-Control", "no-store");
      res.json({ lead: leadJson(lead, projectName, members), notes: await store.listLeadNotes(lead.id) });
    })
  );

  r.patch(
    "/admin/leads/:id",
    rateLimit({ windowMs: 60_000, max: 120 }),
    requirePermission("leads:update"),
    wrap(async (req, res) => {
      const s = req.session!;
      const live = await ownLead(req, res);
      if (!live) return;
      const lead = { ...live }; // snapshot (the memory store hands out live objects)
      const notes: string[] = [];
      let saved = lead;
      if (req.body?.status !== undefined) {
        const status = String(req.body.status).toUpperCase() as LeadStatus;
        if (!LEAD_STATUSES.includes(status)) return res.status(422).json({ error: { code: "invalid", message: "Status must be new, contacted, won or lost" } });
        if (status !== lead.status) {
          saved = await store.setLeadStatus(lead.id, status);
          notes.push(`${LABEL[lead.status].toLowerCase()} → ${LABEL[status].toLowerCase()}`);
        }
      }
      if (req.body?.assigneeId !== undefined) {
        const to = req.body.assigneeId === null || req.body.assigneeId === "" ? null : String(req.body.assigneeId);
        // agents may only take an unassigned lead for themselves (or give back their own); admins assign anyone
        if (!isAdmin(s.role) && !((to === s.sub && !lead.assigneeId) || (to === null && lead.assigneeId === s.sub))) {
          return res.status(403).json({ error: { code: "forbidden", message: "Only an admin can assign leads to other people" } });
        }
        let name = "nobody";
        if (to) {
          const m = await store.getUser(to);
          if (!m || m.organizationId !== lead.organizationId) return res.status(422).json({ error: { code: "invalid", message: "This person is not in the company of the lead" } });
          name = m.name;
        }
        if (to !== lead.assigneeId) {
          saved = await store.assignLead(lead.id, to);
          notes.push(`assigned to ${name}`);
          // Notification settings → "e-mail the agent a lead is assigned to"
          const project = await store.getProject(lead.projectId);
          const agent = to && to !== s.sub ? await store.getUser(to) : null;
          if (agent && project?.notifications.notifyAssignee)
            void sendLeadEmail({ project: project.name, name: lead.name, phone: lead.phone, email: lead.email, message: lead.message, unitCode: lead.unitCode, url: null }, [agent.email]);
        }
      }
      if (notes.length) await audit(store, req, { action: "lead.update", entity: "lead", entityId: lead.id, organizationId: lead.organizationId, summary: `Lead ${lead.name}${lead.unitCode ? ` (${lead.unitCode})` : ""}: ${notes.join(", ")}` });
      const { projectName, members } = await context(req);
      res.json({ lead: leadJson(saved, projectName, members) });
    })
  );

  /* P11 privacy: a buyer asks us to delete their data. Admins only; the audit line keeps no personal data. */
  r.delete(
    "/admin/leads/:id",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("leads:delete"),
    wrap(async (req, res) => {
      const lead = await ownLead(req, res);
      if (!lead) return;
      await store.deleteLead(lead.id);
      await audit(store, req, { action: "lead.delete", entity: "lead", entityId: lead.id, organizationId: lead.organizationId, summary: "Lead deleted on the buyer's request (name, phone, e-mail and notes removed)" });
      res.status(204).end();
    })
  );

  r.post(
    "/admin/leads/:id/notes",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("leads:update"),
    wrap(async (req, res) => {
      const lead = await ownLead(req, res);
      if (!lead) return;
      const text = String(req.body?.text ?? "").replace(/\r\n/g, "\n").trim().slice(0, 2000);
      if (!text) return res.status(422).json({ error: { code: "invalid", message: "Write a note first" } });
      const s = req.session!;
      const me = s.sub === "admin-token" ? null : await store.getUser(s.sub);
      const note = await store.addLeadNote({ leadId: lead.id, authorId: me?.id ?? null, authorName: me?.name ?? s.email, text });
      await audit(store, req, { action: "lead.note", entity: "lead", entityId: lead.id, organizationId: lead.organizationId, summary: `Note on lead ${lead.name}: “${text.slice(0, 80)}${text.length > 80 ? "…" : ""}”` });
      res.status(201).json({ note });
    })
  );

  return r;
}
