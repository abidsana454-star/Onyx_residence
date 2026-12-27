import type { HandlerResult } from "./types.js";

/** Minimal shapes so this file (and its tests) do not depend on Express. */
export type ReqLike = { headers: Record<string, string | string[] | undefined> };
export type ResLike = {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  end(body?: string): unknown;
};

/** Browsers/CDNs may store the response but must revalidate every time (cheap 304), so admin changes show up at once. */
export const CACHE_CONTROL = "public, max-age=0, must-revalidate";

export function etagMatches(header: string | string[] | undefined, etag: string | undefined): boolean {
  if (!etag || !header) return false;
  const raw = Array.isArray(header) ? header.join(",") : header;
  if (raw.trim() === "*") return true;
  const strip = (t: string) => t.trim().replace(/^W\//, "");
  return raw.split(",").some((t) => strip(t) === strip(etag));
}

export function sendResult(req: ReqLike, res: ResLike, result: HandlerResult, startedAt?: bigint) {
  if (startedAt !== undefined) {
    const ms = Number(process.hrtime.bigint() - startedAt) / 1e6;
    res.setHeader("Server-Timing", `app;dur=${ms.toFixed(1)}`);
  }
  for (const [k, v] of Object.entries(result.headers ?? {})) res.setHeader(k, v);

  if (result.status === 200 && result.etag) {
    res.setHeader("ETag", result.etag);
    res.setHeader("Cache-Control", CACHE_CONTROL);
    if (etagMatches(req.headers["if-none-match"], result.etag)) {
      res.statusCode = 304;
      res.end();
      return;
    }
  }
  res.statusCode = result.status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(result.body));
}
