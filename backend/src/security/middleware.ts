import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/**
 * Admin guard for write / export endpoints.
 * Send `Authorization: Bearer <ADMIN_TOKEN>`. If ADMIN_TOKEN is not set the endpoints are
 * closed (503) — never open by accident. Replace with real user login (Auth.js / JWT) in the admin panel phase.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const expected = process.env.ADMIN_TOKEN ?? "";
  if (expected.length < 16) {
    res.status(503).json({ error: { code: "admin_disabled", message: "ADMIN_TOKEN is not configured on the server" } });
    return;
  }
  const header = req.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!safeEqual(given, expected)) {
    res.status(401).json({ error: { code: "unauthorized", message: "Valid admin token required" } });
    return;
  }
  next();
}

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Basic security headers (helmet-style) without an extra dependency. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  if (process.env.NODE_ENV === "production") res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  next();
}

/**
 * Small in-memory fixed-window rate limiter (per IP).
 * Good for a single server; switch to a Redis-backed limiter when running several instances.
 */
export function rateLimit({ windowMs, max }: { windowMs: number; max: number }) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip ?? "unknown";
    let entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    }
    entry.count++;
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - entry.count)));
    if (entry.count > max) {
      res.setHeader("Retry-After", String(Math.ceil((entry.reset - now) / 1000)));
      res.status(429).json({ error: { code: "rate_limited", message: "Too many requests, try again shortly" } });
      return;
    }
    next();
  };
}
