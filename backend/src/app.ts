import express, { type Express, type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import type { PublicApi } from "./api/publicApi.js";
import { publicRouter } from "./routes/public.js";
import { rateLimit, securityHeaders } from "./security/middleware.js";
import { reportError } from "./monitoring/sentry.js";
import { isPartUpload, isUploadControl } from "./routes/files.js";

/** Builds the Express app. `extend` lets server.ts add admin routes before the 404/error handlers. */
export function createApp(publicApi: PublicApi, extend?: (app: Express) => void, opts: { siteOrigin?: (origin: string) => Promise<boolean> } = {}): Express {
  const app = express();
  app.disable("x-powered-by");
  // Behind a proxy/CDN (Vercel, Cloudflare, Nginx) so req.ip is the real client IP
  if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || true);
  app.use(securityHeaders);
  app.use(
    cors({
      // the main site (CORS_ORIGIN; dev: any localhost port) + P8 project sites on their own subdomain / custom domain
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        const fixed = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim()).includes(origin) : /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
        if (fixed || !opts.siteOrigin) return cb(null, fixed);
        opts.siteOrigin(origin).then((ok) => cb(null, ok), () => cb(null, false));
      },
      exposedHeaders: ["ETag", "Server-Timing", "Content-Range", "Content-Disposition"], // Content-Disposition: download names (Excel export)
      credentials: true, // the website sends the session cookie
    })
  );
  // Project images are sent as data-URLs (already downscaled in the browser) → bigger limit only on that route
  // (unit types carry up to 8 plan images + a cover, each ≤ 2.5 MB after browser downscaling)
  app.use("/api/admin/projects", express.json({ limit: "12mb" }));
  app.use(express.json({ limit: "100kb" }));
  const limit = rateLimit({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_PER_MIN ?? 300) });
  // big uploads send thousands of parts through signed links — those skip the per-IP request limit;
  // the start / resume / finish calls of an upload get their own, larger budget (hundreds of render frames at once)
  const uploadLimit = rateLimit({ windowMs: 60_000, max: Number(process.env.UPLOAD_RATE_LIMIT_PER_MIN ?? 3000) });
  app.use("/api", (req, res, next) => {
    const path = req.originalUrl.split("?")[0];
    if (isPartUpload(path)) return next();
    if (isUploadControl(path)) return uploadLimit(req, res, next);
    return limit(req, res, next);
  });

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api", publicRouter(publicApi));
  extend?.(app);

  app.use("/api", (_req, res) => res.status(404).json({ error: { code: "not_found", message: "Unknown endpoint" } }));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    // Client errors from the body parser (too large / broken JSON) keep their status instead of a 500
    const status = (err as { status?: number })?.status;
    if (status === 413) return void res.status(413).json({ error: { code: "too_large", message: "Request is too large" } });
    if (status === 400) return void res.status(400).json({ error: { code: "bad_request", message: "Invalid request body" } });
    console.error(err);
    reportError(err); // P11: Sentry, when SENTRY_DSN is set
    res.status(500).json({ error: { code: "internal", message: "Something went wrong" } });
  });
  return app;
}
