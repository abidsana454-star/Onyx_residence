import type { Role, Session } from "./token.js";

/**
 * Client data separation (roadmap day 45 — CRITICAL).
 * Every admin query must go through these helpers so organisation A can never read organisation B.
 */
export const CAN: Record<string, Role[]> = {
  "units:read": ["SUPER_ADMIN", "CLIENT_ADMIN", "SALES_AGENT"],
  "units:edit": ["SUPER_ADMIN", "CLIENT_ADMIN"],
  "units:import": ["SUPER_ADMIN", "CLIENT_ADMIN"],
  "units:export": ["SUPER_ADMIN", "CLIENT_ADMIN"],
  "leads:read": ["SUPER_ADMIN", "CLIENT_ADMIN", "SALES_AGENT"],
  "leads:update": ["SUPER_ADMIN", "CLIENT_ADMIN", "SALES_AGENT"],
  /** P11 privacy: delete a buyer's data when they ask (admins only, never agents) */
  "leads:delete": ["SUPER_ADMIN", "CLIENT_ADMIN"],
  "projects:read": ["SUPER_ADMIN", "CLIENT_ADMIN", "SALES_AGENT"],
  "projects:manage": ["SUPER_ADMIN", "CLIENT_ADMIN"],
  "users:manage": ["SUPER_ADMIN", "CLIENT_ADMIN"],
  "orgs:manage": ["SUPER_ADMIN"],
  "audit:read": ["SUPER_ADMIN", "CLIENT_ADMIN"],
};

export function can(s: Session | null | undefined, action: keyof typeof CAN): boolean {
  return !!s && CAN[action].includes(s.role);
}

/** Prisma-style filter: super admins see everything, everyone else only their organisation. */
export function orgScope(s: Session): { organizationId?: string } {
  if (s.role === "SUPER_ADMIN") return {};
  if (!s.org) throw new Error("User has no organisation");
  return { organizationId: s.org };
}

/** For single records: true only if the record's organisation is visible to this session. */
export function canSeeOrg(s: Session, organizationId: string | null | undefined): boolean {
  return s.role === "SUPER_ADMIN" || (!!s.org && s.org === organizationId);
}
