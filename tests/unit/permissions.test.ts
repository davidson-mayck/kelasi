import { test } from "node:test";
import assert from "node:assert/strict";
import { can, canValidateForRule, type Principal } from "../../src/lib/auth/permissions";

const admin: Principal = { id: "a", role: "admin", departements: [] };
const agent: Principal = { id: "b", role: "agent", departements: ["Brazzaville"] };

test("admin can do everything", () => {
  for (const a of ["users.manage", "links.manage", "school.archive", "audit.readAll", "school.edit"] as const) assert.ok(can(admin, a, "Pool"));
});

test("agent: admin-only actions are refused", () => {
  for (const a of ["users.manage", "links.manage", "school.archive", "audit.readAll"] as const) assert.equal(can(agent, a), false);
});

test("agent: scoped actions limited to assigned départements", () => {
  assert.ok(can(agent, "school.edit", "Brazzaville"));
  assert.equal(can(agent, "school.edit", "Pointe-Noire"), false);
  assert.equal(can(agent, "position.edit", "Pool"), false);
  assert.equal(can(agent, "submission.decide", null), false);
  assert.ok(can(agent, "export"));
  assert.ok(can(agent, "account.self"));
});

test("signed-out visitors can do nothing", () => {
  assert.equal(can(null, "account.self"), false);
});

test("link rule validator restriction", () => {
  assert.ok(canValidateForRule(admin, "any") && canValidateForRule(agent, "any"));
  assert.ok(canValidateForRule(admin, "admin") && !canValidateForRule(agent, "admin"));
  assert.ok(canValidateForRule(agent, "agent") && !canValidateForRule(admin, "agent"));
});
