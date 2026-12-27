/**
 * P9 day "CDN caching".
 *  - Generated files (image sizes) have a content hash in their name → `Cache-Control: public, max-age=31536000, immutable`.
 *  - When a picture is replaced or cleaned up, its old addresses are purged from the CDN.
 * Purge works with Cloudflare when CLOUDFLARE_ZONE_ID + CLOUDFLARE_API_TOKEN + CDN_BASE_URL are set; otherwise it is
 * logged (local / no CDN in front) and nothing else happens.
 */
export const IMMUTABLE = "public, max-age=31536000, immutable";

export type PurgeLog = { at: string; keys: string[]; sent: boolean; error?: string };
const recent: PurgeLog[] = [];
export const purgeLog = () => [...recent];

export async function purgeUrls(keys: string[], fetchImpl: typeof fetch = fetch): Promise<PurgeLog> {
  const zone = process.env.CLOUDFLARE_ZONE_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const base = (process.env.CDN_BASE_URL ?? "").replace(/\/+$/, "");
  const entry: PurgeLog = { at: new Date().toISOString(), keys, sent: false };
  if (zone && token && base && keys.length) {
    try {
      // Cloudflare accepts up to 30 URLs per call
      for (let i = 0; i < keys.length; i += 30) {
        const r = await fetchImpl(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ files: keys.slice(i, i + 30).map((k) => `${base}/${k}`) }),
        });
        if (!r.ok) throw new Error(`Cloudflare purge: HTTP ${r.status}`);
      }
      entry.sent = true;
    } catch (e) {
      entry.error = e instanceof Error ? e.message : String(e);
    }
  }
  recent.unshift(entry);
  recent.length = Math.min(recent.length, 50);
  return entry;
}
