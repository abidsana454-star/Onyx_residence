import { createHmac, timingSafeEqual } from "node:crypto";

/** Roles: Onyx Renders staff see every client; client admins manage their own organisation; agents handle leads. */
export type Role = "SUPER_ADMIN" | "CLIENT_ADMIN" | "SALES_AGENT";
export type Session = { sub: string; email: string; role: Role; org: string | null; exp: number };

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function secret() {
  const s = process.env.AUTH_SECRET ?? "";
  if (s.length < 32) throw new Error("AUTH_SECRET must be set (32+ random characters)");
  return s;
}

/** Signed session token (JWT, HS256). Default lifetime 12 h. */
export function signSession(data: Omit<Session, "exp">, ttlSeconds = 12 * 3600, now = Date.now()): string {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({ ...data, exp: Math.floor(now / 1000) + ttlSeconds }));
  const sig = createHmac("sha256", secret()).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

export function verifySession(token: string, now = Date.now()): Session | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts;
  let expected: Buffer;
  try {
    expected = createHmac("sha256", secret()).update(`${h}.${p}`).digest();
  } catch {
    return null;
  }
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const head = JSON.parse(Buffer.from(h, "base64url").toString());
    if (head.alg !== "HS256") return null;
    const s = JSON.parse(Buffer.from(p, "base64url").toString()) as Session;
    if (!s.exp || s.exp * 1000 < now) return null;
    return s;
  } catch {
    return null;
  }
}
