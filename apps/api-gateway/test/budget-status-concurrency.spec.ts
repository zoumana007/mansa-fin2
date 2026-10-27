import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "./support/budget-service.js";
type Status = "ACTIVE" | "PAUSED" | "ARCHIVED";
const enabled = {
  evaluateForClient: () =>
    Promise.resolve({
      allowed: true,
      mode: "ENABLED",
      servicingEnabled: true,
      newOperationsEnabled: false,
    }),
};
function fixture(initial: Status, beforeUpdate?: () => Status) {
  let status = initial,
    writes = 0;
  const service = new BudgetService(
    {
      clientBudget: {
        findFirst: (query: { where: { id: string; ownerUserId: string } }) => {
          assert.deepEqual(query.where, { id: "budget", ownerUserId: "owner" });
          return Promise.resolve({ id: "budget", status });
        },
        updateMany: (input: {
          where: { id: string; ownerUserId: string; status: Status };
          data: { status: Status };
        }) => {
          assert.deepEqual(input.where, { id: "budget", ownerUserId: "owner", status: initial });
          if (beforeUpdate) status = beforeUpdate();
          if (input.where.status !== status) return Promise.resolve({ count: 0 });
          writes++;
          status = input.data.status;
          return Promise.resolve({ count: 1 });
        },
      },
    } as never,
    enabled as never,
  );
  return { service, writes: () => writes, status: () => status };
}
void test("same-state verification is read-only, including paused and archived budgets", async () => {
  for (const state of ["ACTIVE", "PAUSED", "ARCHIVED"] as const) {
    const f = fixture(state);
    assert.equal((await f.service.updateStatus("owner", "budget", state)).status, state);
    assert.equal(f.writes(), 0);
  }
});
void test("an archive committed between read and update cannot be reopened by stale pause or resume", async () => {
  for (const [initial, target] of [
    ["ACTIVE", "PAUSED"],
    ["PAUSED", "ACTIVE"],
  ] as const) {
    const f = fixture(initial, () => "ARCHIVED");
    await assert.rejects(f.service.updateStatus("owner", "budget", target), /changed concurrently/);
    assert.equal(f.writes(), 0);
    assert.equal(f.status(), "ARCHIVED");
  }
});
void test("a concurrent identical transition can be verified without a second write", async () => {
  const f = fixture("ACTIVE", () => "PAUSED");
  assert.equal((await f.service.updateStatus("owner", "budget", "PAUSED")).status, "PAUSED");
  assert.equal(f.writes(), 0);
});
void test("changed status, missing ownership and current capability denial never become false success", async () => {
  const f = fixture("ACTIVE", () => "PAUSED");
  await assert.rejects(
    f.service.updateStatus("owner", "budget", "ARCHIVED"),
    /changed concurrently/,
  );
  const missing = new BudgetService(
    { clientBudget: { findFirst: () => Promise.resolve(null) } } as never,
    enabled as never,
  );
  await assert.rejects(missing.updateStatus("owner", "budget", "ACTIVE"), /cannot transition/);
  const denied = new BudgetService(
    {
      clientBudget: { findFirst: () => Promise.resolve({ id: "budget", status: "ACTIVE" }) },
    } as never,
    { evaluateForClient: () => Promise.resolve({ allowed: false }) } as never,
  );
  await assert.rejects(denied.updateStatus("owner", "budget", "ACTIVE"), /capability/);
  await assert.rejects(f.service.updateStatus("owner", "budget", "UNKNOWN" as Status), /invalid/);
});
