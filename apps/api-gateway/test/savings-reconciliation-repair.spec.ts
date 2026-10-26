import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { SavingsReconciliationController } from "../src/savings/savings-reconciliation.controller.js";
import { SavingsReconciliationRepairService } from "../src/savings/savings-reconciliation-repair.service.js";
import { REQUIRED_PERMISSIONS_KEY, MFA_REQUIRED_KEY } from "../src/security/access.decorators.js";

void test("repair requires MFA and a distinct execution permission plus financial audit access", () => {
  assert.equal(Reflect.getMetadata(MFA_REQUIRED_KEY, SavingsReconciliationController), true);
  const method: unknown = Object.getOwnPropertyDescriptor(
    SavingsReconciliationController.prototype,
    "repair",
  )?.value;
  assert.ok(typeof method === "function");
  assert.deepEqual(Reflect.getMetadata(REQUIRED_PERMISSIONS_KEY, method), [
    "ledger.audit.read",
    "savings.reconciliation.execute",
  ]);
});

void test("repair refuses blank and excessive reasons before any database access", () => {
  const service = new SavingsReconciliationRepairService({} as never, {} as never);
  for (const reason of ["     ", "abc", "x".repeat(1001)])
    assert.throws(() => service.execute("review", "actor", reason), /reason/);
});

void test("repair controller takes actor only from the authenticated session", async () => {
  let invocation: unknown[] = [];
  const controller = new SavingsReconciliationController(
    {} as never,
    {} as never,
    {
      execute: (...args: unknown[]) => {
        invocation = args;
        return Promise.resolve({ id: "receipt" });
      },
    } as never,
  );
  assert.deepEqual(
    await controller.repair("review", { reason: "Repair reason" }, {
      authentication: { userId: "session-actor" },
    } as never),
    { id: "receipt" },
  );
  assert.deepEqual(invocation, ["review", "session-actor", "Repair reason"]);
});
