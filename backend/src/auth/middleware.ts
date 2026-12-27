import type { NextFunction, Request, Response } from "express";
import { safeEqual } from "../security/middleware.js";
import { can, CAN } from "./access.js";
import { verifySession, type Session } from "./token.js";

export const SESSION_COOKIE = "onyx_session";

declare module "express-serve-static-core" {
  interface Request {
    session?: Session;
  }
}

function readCookie(req: Request, name: string) {
  const raw = req.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return "";
}

/** Session from `Authorization: Bearer <token>` or the httpOnly session cookie. ADMIN_TOKEN still works as a super-admin key for scripts. */
export function getSession(req: Request): Session | null {
  const header = req.get("authorization") ?? "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const adminKey = process.env.ADMIN_TOKEN ?? "";
  if (bearer && adminKey.length >= 16 && safeEqual(bearer, adminKey)) {
    return { sub: "admin-token", email: "admin-token", role: "SUPER_ADMIN", org: null, exp: Number.MAX_SAFE_INTEGER };
  }
  const token = bearer || readCookie(req, SESSION_COOKIE);
  return token ? verifySession(token) : null;
}

/** Origins allowed to send cookie-authenticated writes (CSRF protection on top of SameSite=Lax). */
function originAllowed(req: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  if ((req.get("authorization") ?? "").startsWith("Bearer ")) return true; // token auth is not sent automatically by browsers
  const origin = req.get("origin") ?? "";
  if (!origin) return false;
  const allowed = (process.env.CORS_ORIGIN ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (allowed.includes(origin)) return true;
  // dev: any localhost port; production: same host as the API (requests proxied through the website)
  if (process.env.NODE_ENV !== "production" && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) return true;
  return origin === `${req.protocol}://${req.get("host")}`;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!originAllowed(req)) {
    res.status(403).json({ error: { code: "bad_origin", message: "Request blocked (origin not allowed)" } });
    return;
  }
  const s = getSession(req);
  if (!s) {
    res.status(401).json({ error: { code: "unauthorized", message: "Please log in" } });
    return;
  }
  req.session = s;
  next();
}

/** requireAuth + permission check. */
export function requirePermission(action: keyof typeof CAN) {
  return (req: Request, res: Response, next: NextFunction) =>
    requireAuth(req, res, () => {
      if (!can(req.session, action)) {
        res.status(403).json({ error: { code: "forbidden", message: "Your role cannot do this" } });
        return;
      }
      next();
    });
}
