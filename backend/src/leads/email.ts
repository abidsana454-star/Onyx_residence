/** Lead notification e-mail via Resend's HTTP API (no SDK needed). Without RESEND_API_KEY it only logs. */
export type LeadMail = { project: string; name: string; phone: string; email: string | null; message: string | null; unitCode: string | null; url: string | null };

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function leadEmailHtml(l: LeadMail): string {
  const row = (k: string, v: string | null) => (v ? `<tr><td style="padding:6px 12px;color:#7d899f">${k}</td><td style="padding:6px 12px;color:#0a1430"><b>${escapeHtml(v)}</b></td></tr>` : "");
  return `<div style="font-family:Inter,Arial,sans-serif;max-width:560px">
  <h2 style="color:#0a1430;margin:0 0 4px">New enquiry — ${escapeHtml(l.project)}</h2>
  <p style="color:#4e5f84;margin:0 0 16px">${l.unitCode ? `Unit <b>${escapeHtml(l.unitCode)}</b>` : "General enquiry"}</p>
  <table style="border-collapse:collapse;background:#f3f5f9;border-radius:12px">${row("Name", l.name)}${row("Phone", l.phone)}${row("Email", l.email)}${row("Message", l.message)}${row("Page", l.url)}</table>
  <p style="color:#7d899f;font-size:12px;margin-top:16px">Sent by Onyx Renders · reply within 15 minutes to win the lead.</p></div>`;
}

export async function sendLeadEmail(l: LeadMail, recipients: string[] = []): Promise<"sent" | "skipped" | "failed"> {
  const key = process.env.RESEND_API_KEY;
  const to = recipients.length ? recipients : process.env.LEADS_NOTIFY_EMAIL ? [process.env.LEADS_NOTIFY_EMAIL] : [];
  if (!key || !to.length) {
    console.log(`[lead] ${l.project} · ${l.unitCode ?? "-"} · ${l.name} ${l.phone} (email not configured)`);
    return "skipped";
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.LEADS_FROM_EMAIL ?? "Onyx Renders <leads@onyxrenders.com>",
        to: to.flatMap((t) => t.split(",").map((s) => s.trim())).filter(Boolean),
        reply_to: l.email ?? undefined,
        subject: `New enquiry: ${l.unitCode ?? l.project} — ${l.name}`,
        html: leadEmailHtml(l),
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

/** Invitation e-mail (Team / Organisations → Invite). Without RESEND_API_KEY it only logs; the admin copies the link. */
export async function sendInviteEmail(i: { to: string; organisation: string; role: string; invitedBy: string | null; link: string; expiresAt: Date }): Promise<"sent" | "skipped" | "failed"> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[invite] ${i.to} → ${i.organisation} (${i.role}) — email not configured, share the link from the admin panel`);
    return "skipped";
  }
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px">
  <h2 style="color:#0a1430;margin:0 0 8px">You're invited to ${escapeHtml(i.organisation)}</h2>
  <p style="color:#4e5f84;margin:0 0 20px">${i.invitedBy ? `${escapeHtml(i.invitedBy)} invited you` : "You have been invited"} to join <b>${escapeHtml(i.organisation)}</b> on Onyx Renders as <b>${escapeHtml(i.role)}</b>.</p>
  <p><a href="${escapeHtml(i.link)}" style="display:inline-block;background:#114046;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Accept invitation</a></p>
  <p style="color:#7d899f;font-size:12px;margin-top:20px">The link works until ${i.expiresAt.toUTCString()}. If you didn't expect this e-mail you can ignore it.</p></div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.INVITES_FROM_EMAIL ?? process.env.LEADS_FROM_EMAIL ?? "Onyx Renders <team@onyxrenders.com>", to: [i.to], subject: `Join ${i.organisation} on Onyx Renders`, html }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
