import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "./support/budget-service.js";

const input = {
  title: "Budget",
  scope: "PERIOD" as const,
  walletId: "wallet",
  currencyCode: "XOF",
  limitAmount: "100",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-02-01T00:00:00.000Z",
};
const enabled = {
  allowed: true,
  mode: "ENABLED",
  newOperationsEnabled: true,
  servicingEnabled: true,
};

void test("budget creation requires enabled mode and explicit new-operation permission before database writes", async () => {
  for (const decision of [
    ...["READ_ONLY", "SERVICING_ONLY", "DISABLED", "MAINTENANCE", "UNKNOWN"].map((mode) => ({
      ...enabled,
      mode,
    })),
    { ...enabled, newOperationsEnabled: false },
    { ...enabled, newOperationsEnabled: undefined },
    { ...enabled, mode: undefined },
  ]) {
    const service = new BudgetService(
      {} as never,
      {
        evaluateForClient: () => Promise.resolve(decision),
      } as never,
    );
    await assert.rejects(service.create("owner", input), /capability/);
  }
});

void test("read-only budgets remain readable and same-state status confirmation never becomes a write", async () => {
  const service = new BudgetService(
    {
      clientBudget: {
        findMany: () => Promise.resolve([]),
        findFirst: () => Promise.resolve({ id: "budget", status: "PAUSED" }),
      },
    } as never,
    {
      evaluateForClient: () =>
        Promise.resolve({
          ...enabled,
          mode: "READ_ONLY",
          newOperationsEnabled: false,
          servicingEnabled: false,
        }),
    } as never,
  );
  assert.deepEqual(await service.list("owner"), []);
  assert.deepEqual(await service.usage("owner"), []);
  assert.equal((await service.updateStatus("owner", "budget", "PAUSED")).status, "PAUSED");
  await assert.rejects(service.updateStatus("owner", "budget", "ACTIVE"), /capability/);
  await assert.rejects(service.updateStatus("owner", "budget", "ARCHIVED"), /capability/);
});

void test("budget state writes require explicit servicing permission, not just allowed or new operations", async () => {
  let writes = 0;
  let status = "ACTIVE";
  const decision = { ...enabled, newOperationsEnabled: false };
  const service = new BudgetService(
    {
      clientBudget: {
        findFirst: () => Promise.resolve({ id: "budget", status }),
        updateMany: (query: { data: { status: string } }) => {
          writes++;
          status = query.data.status;
          return Promise.resolve({ count: 1 });
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(decision) } as never,
  );
  for (const mode of ["READ_ONLY", "MAINTENANCE", "DISABLED", "UNKNOWN"]) {
    decision.mode = mode;
    await assert.rejects(service.updateStatus("owner", "budget", "PAUSED"), /capability/);
  }
  decision.mode = "SERVICING_ONLY";
  decision.servicingEnabled = false;
  await assert.rejects(service.updateStatus("owner", "budget", "PAUSED"), /capability/);
  assert.equal(writes, 0);
  decision.servicingEnabled = true;
  assert.equal((await service.updateStatus("owner", "budget", "PAUSED")).status, "PAUSED");
  assert.equal(writes, 1);
  assert.equal((await service.updateStatus("owner", "budget", "ARCHIVED")).status, "ARCHIVED");
  assert.equal(writes, 2);
});

void test("a read-only project capability also denies new project budgets without changing other scopes", async () => {
  const service = new BudgetService(
    {
      wallet: { findFirst: () => Promise.resolve({ id: "wallet", currencyCode: "XOF" }) },
    } as never,
    {
      evaluateForClient: (_user: string, key: string) =>
        Promise.resolve({
          ...enabled,
          mode: key === "projects" ? "READ_ONLY" : "ENABLED",
        }),
    } as never,
  );
  await assert.rejects(
    service.create("owner", {
      ...input,
      scope: "PROJECT",
      scopeValue: "11111111-1111-4111-8111-111111111111",
    }),
    /project capability/,
  );
});
