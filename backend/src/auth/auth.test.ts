import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "./password.js";
import { signSession, verifySession } from "./token.js";
import { can, canSeeOrg, orgScope } from "./access.js";
import { checkLead, normalizePhone } from "../leads/validate.js";
import { escapeHtml, leadEmailHtml } from "../leads/email.js";

process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";

test("password hash round-trip; wrong password fails; short password rejected", async () => {
  const h = await hashPassword("correct horse battery");
  assert.match(h, /^scrypt\$/);
  assert.equal(await verifyPassword("correct horse battery", h), true);
  assert.equal(await verifyPassword("wrong password!!", h), false);
  await assert.rejects(() => hashPassword("short"));
});

test("session token: valid, tampered, expired, wrong secret", () => {
  const t = signSession({ sub: "u1", email: "a@b.c", role: "CLIENT_ADMIN", org: "org1" });
  assert.equal(verifySession(t)?.org, "org1");
  const [h, p, s] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: "u1", email: "a@b.c", role: "SUPER_ADMIN", org: null, exp: 9e9 })).toString("base64url");
  assert.equal(verifySession(`${h}.${forged}.${s}`), null, "role escalation must fail");
  assert.equal(verifySession(signSession({ sub: "u", email: "e", role: "SALES_AGENT", org: "o" }, 60, Date.now() - 3600_000)), null, "expired");
  process.env.AUTH_SECRET = "another-secret-0123456789-0123456789-xyz";
  assert.equal(verifySession(t), null);
  process.env.AUTH_SECRET = "test-secret-0123456789-0123456789-abcdef";
  void p;
});

test("roles: each role is allowed / blocked correctly", () => {
  const agent = { sub: "a", email: "", role: "SALES_AGENT" as const, org: "o1", exp: 0 };
  const admin = { ...agent, role: "CLIENT_ADMIN" as const };
  const sup = { ...agent, role: "SUPER_ADMIN" as const, org: null };
  assert.equal(can(agent, "leads:read"), true);
  assert.equal(can(agent, "units:import"), false);
  assert.equal(can(admin, "units:import"), true);
  assert.equal(can(admin, "orgs:manage"), false);
  assert.equal(can(sup, "orgs:manage"), true);
  assert.equal(can(null, "leads:read"), false);
});

test("client data separation: org A never sees org B", () => {
  const a = { sub: "a", email: "", role: "CLIENT_ADMIN" as const, org: "orgA", exp: 0 };
  const sup = { ...a, role: "SUPER_ADMIN" as const, org: null };
  assert.deepEqual(orgScope(a), { organizationId: "orgA" });
  assert.deepEqual(orgScope(sup), {});
  assert.equal(canSeeOrg(a, "orgA"), true);
  assert.equal(canSeeOrg(a, "orgB"), false);
  assert.equal(canSeeOrg(a, null), false);
  assert.equal(canSeeOrg(sup, "orgB"), true);
  assert.throws(() => orgScope({ ...a, org: null }));
});

test("phone numbers: Pakistan + US formats", () => {
  assert.equal(normalizePhone("0300 1234567"), "+923001234567");
  assert.equal(normalizePhone("+92 321-1234567"), "+923211234567");
  assert.equal(normalizePhone("(555) 123-4567"), "+15551234567");
  assert.equal(normalizePhone("+1 212 555 0100"), "+12125550100");
  assert.equal(normalizePhone("12345"), null);
});

test("lead checks: valid, honeypot, too fast, bad fields", () => {
  const now = Date.now();
  const ok = checkLead({ name: "Ali Khan", phone: "03001234567", email: "ali@example.com", message: "Call me", ts: now - 10_000 }, now);
  assert.equal(ok.ok, true);
  const bot = checkLead({ name: "x", phone: "03001234567", website: "http://spam", ts: now - 10_000 }, now);
  assert.equal(bot.ok, false);
  assert.equal(!bot.ok && bot.spam, true);
  const fast = checkLead({ name: "Ali", phone: "03001234567", ts: now - 500 }, now);
  assert.equal(!fast.ok && fast.spam, true);
  const bad = checkLead({ name: "A", phone: "abc", email: "nope", ts: now - 10_000 }, now);
  assert.equal(bad.ok, false);
  assert.deepEqual(!bad.ok && Object.keys(bad.errors).sort(), ["email", "name", "phone"]);
});

test("lead e-mail escapes user input", () => {
  assert.equal(escapeHtml(`<script>"x"&'`), "&lt;script&gt;&quot;x&quot;&amp;&#39;");
  const html = leadEmailHtml({ project: "P", name: "<b>evil</b>", phone: "+92", email: null, message: null, unitCode: "A.1.01", url: null });
  assert.ok(!html.includes("<b>evil</b>"));
  assert.ok(html.includes("A.1.01"));
});

import { loginFailed, loginLocked, loginOk } from "./lockout.js";
test("login lockout: 5 wrong passwords lock the e-mail for 15 minutes, success resets", () => {
  const e = "victim@example.com", t0 = 1_000_000;
  for (let i = 0; i < 4; i++) loginFailed(e, t0);
  assert.equal(loginLocked(e, t0), false);
  loginFailed(e, t0);
  assert.equal(loginLocked(e, t0 + 1000), true);
  assert.equal(loginLocked(e, t0 + 16 * 60_000), false, "unlocks after 15 min");
  loginOk(e);
  assert.equal(loginLocked(e, t0), false);
});
