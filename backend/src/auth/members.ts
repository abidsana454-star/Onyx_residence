import type { Role } from "./token.js";

/** Validation for sign-up and for members added on the Team page. */
export type MemberInput = { name: string; email: string; password: string; role: Role };

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
export const ROLES: Role[] = ["SUPER_ADMIN", "CLIENT_ADMIN", "SALES_AGENT"];

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function checkMember(body: Record<string, unknown>, defaultRole: Role = "CLIENT_ADMIN"):
  | { ok: true; value: MemberInput }
  | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = str(body.name).replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60) errors.name = "Name must be 2–60 characters";
  const email = str(body.email).toLowerCase();
  if (!EMAIL.test(email)) errors.email = "Enter a valid e-mail address";
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 10) errors.password = "Password must be at least 10 characters";
  else if (password.length > 200) errors.password = "Password is too long";
  const role = (str(body.role) || defaultRole) as Role;
  if (!ROLES.includes(role)) errors.role = "Unknown role";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name, email, password, role } };
}

/** Roles a signed-in user may hand out. Client admins can't create super admins. */
export function canAssignRole(actor: Role, role: Role) {
  if (actor === "SUPER_ADMIN") return true;
  if (actor === "CLIENT_ADMIN") return role === "CLIENT_ADMIN" || role === "SALES_AGENT";
  return false;
}
