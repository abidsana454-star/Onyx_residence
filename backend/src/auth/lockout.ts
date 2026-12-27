/** Brute-force protection per e-mail: 5 wrong passwords → locked for 15 minutes (on top of the per-IP rate limit). */
const MAX_FAILS = 5, LOCK_MS = 15 * 60_000;
const fails = new Map<string, { n: number; until: number }>();
export function loginLocked(email: string, now = Date.now()) {
  const f = fails.get(email);
  return !!f && f.until > now;
}
export function loginFailed(email: string, now = Date.now()) {
  const f = fails.get(email) ?? { n: 0, until: 0 };
  f.n = f.until && f.until < now ? 1 : f.n + 1;
  f.until = f.n >= MAX_FAILS ? now + LOCK_MS : 0;
  fails.set(email, f);
  if (fails.size > 50_000) fails.clear();
}
export function loginOk(email: string) {
  fails.delete(email);
}
