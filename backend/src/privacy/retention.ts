import type { AdminStore } from "../auth/store.js";

/**
 * P11 privacy — lead retention. Set LEAD_RETENTION_DAYS (e.g. 730 = two years) and leads older than that are removed
 * once at start-up and then every 24 hours. Not set (or 0) → nothing is ever removed automatically.
 */
export function retentionDays(env: NodeJS.ProcessEnv = process.env): number {
  const n = Math.floor(Number(env.LEAD_RETENTION_DAYS ?? 0));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export async function purgeOldLeads(store: AdminStore, days: number, now = Date.now()): Promise<number> {
  if (!days) return 0;
  return store.purgeLeadsBefore(new Date(now - days * 86_400_000));
}

export function startLeadRetention(store: AdminStore, env: NodeJS.ProcessEnv = process.env) {
  const days = retentionDays(env);
  if (!days) return null;
  const run = () =>
    purgeOldLeads(store, days)
      .then((n) => n && console.log(`Lead retention: removed ${n} lead${n === 1 ? "" : "s"} older than ${days} days`))
      .catch((e) => console.error("Lead retention failed:", (e as Error).message));
  void run();
  const t = setInterval(run, 24 * 3_600_000);
  t.unref();
  return t;
}
