import type { Request } from "express";
import type { AdminStore } from "../auth/store.js";

/**
 * Audit log helper: one line per admin change — who (from the session), what, which record, when.
 * Never throws: a failed log write must not undo the change the admin just made.
 */
export type AuditInput = {
  action: string; entity: string; entityId?: string | null; summary: string;
  organizationId?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  details?: Record<string, any> | null;
};

/** Actions shown in the audit log filter (keep in sync with the calls). */
export const AUDIT_ACTIONS: Record<string, string> = {
  "auth.login": "Signed in",
  "org.create": "Organisation created",
  "user.invite": "Invite sent",
  "invite.revoke": "Invite cancelled",
  "invite.accept": "Invite accepted",
  "user.add": "Member added",
  "user.remove": "Member removed",
  "project.create": "Project created",
  "project.update": "Project edited",
  "project.delete": "Project deleted",
  "project.settings": "Project settings",
  "structure.update": "Structure edited",
  "unittype.create": "Unit type added",
  "unittype.update": "Unit type edited",
  "unittype.delete": "Unit type deleted",
  "units.update": "Units edited",
  "units.import": "Excel import",
  "units.export": "Excel export",
  "prices.update": "Prices & status",
  "website.update": "Website edited",
  "lead.update": "Lead updated",
  "lead.note": "Lead note",
  "leads.export": "Leads export",
  "view.create": "View added",
  "view.update": "View edited",
  "view.delete": "View deleted",
  "asset.replace": "Render replaced",
  "masks.update": "Masks saved",
  "cache.clear": "Cache cleared",
  "branding.update": "Branding",
  "content.update": "Texts",
  "notifications.update": "Notifications",
  "project.publish": "Published",
  "project.unpublish": "Back to draft",
  "preview.link": "Preview link",
  "project.duplicate": "Project duplicated",
  "domain.subdomain": "Project address",
  "domain.add": "Custom domain added",
  "domain.verify": "Custom domain checked",
  "domain.remove": "Custom domain removed",
  "intro.update": "Intro screen",
  "embed.update": "Website widget",
  "sync.import": "Data sync",
  "sync.settings": "Data sync settings",
  "storage.cleanup": "Storage cleanup",
  "storage.restore": "File restored from trash",
  "masks.build": "Masks built",
  "pdf.template": "PDF sheet template",
  "pdf.batch": "PDF sheets made",
  "images.rebuild": "Image sizes",
  "job.retry": "Job retried",
  "job.cancel": "Job cancelled",
};

export async function audit(store: AdminStore, req: Request, e: AuditInput, actor?: { id: string; email: string; name?: string | null; org?: string | null }) {
  try {
    const s = req.session;
    const who = actor ?? (s ? { id: s.sub, email: s.email, org: s.org } : null);
    if (!who) return;
    const name = actor?.name ?? (who.id === "admin-token" ? "API key" : (await store.getUser(who.id))?.name ?? null);
    await store.addAudit({
      organizationId: e.organizationId !== undefined ? e.organizationId : who.org ?? null,
      actorId: who.id === "admin-token" ? null : who.id,
      actorEmail: who.email,
      actorName: name,
      action: e.action,
      entity: e.entity,
      entityId: e.entityId ?? null,
      summary: e.summary.slice(0, 300),
      details: e.details ?? null,
    });
  } catch (err) {
    console.error("[audit] could not write:", err);
  }
}

/** "status: available → sold, price: 1,200,000 → 1,150,000" */
export function describeChanges(before: Record<string, unknown>, after: Record<string, unknown>, fields: string[]) {
  const fmt = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "number" ? v.toLocaleString("en-US") : String(v));
  return fields
    .filter((f) => after[f] !== undefined && JSON.stringify(before[f]) !== JSON.stringify(after[f]))
    .map((f) => `${f}: ${fmt(before[f])} → ${fmt(after[f])}`)
    .join(", ");
}
