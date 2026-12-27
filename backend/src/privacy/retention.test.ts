import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryAdminStore } from "../auth/store.js";
import { purgeOldLeads, retentionDays } from "./retention.js";

test("lead retention: off by default, removes only leads older than the limit", async () => {
  assert.equal(retentionDays({}), 0);
  assert.equal(retentionDays({ LEAD_RETENTION_DAYS: "abc" }), 0);
  assert.equal(retentionDays({ LEAD_RETENTION_DAYS: "730" }), 730);
  const store = await createMemoryAdminStore([{ id: "p1", slug: "p1", name: "P1" }], new Map());
  const a = await store.createLead({ projectId: "p1", organizationId: "org_demo", name: "Old", phone: "1", email: null, message: null, unitId: null, unitCode: null, source: "website" } as never);
  const b = await store.createLead({ projectId: "p1", organizationId: "org_demo", name: "New", phone: "2", email: null, message: null, unitId: null, unitCode: null, source: "website" } as never);
  a.createdAt = new Date(Date.now() - 800 * 86_400_000);
  await store.addLeadNote({ leadId: a.id, authorId: null, authorName: "x", text: "note" });
  assert.equal(await purgeOldLeads(store, 0), 0, "0 days = never delete");
  assert.equal(await purgeOldLeads(store, 730), 1);
  assert.equal(await store.getLead(a.id), null);
  assert.deepEqual(await store.listLeadNotes(a.id), []);
  assert.ok(await store.getLead(b.id));
});
