import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "./support/budget-service.js";
const input = {
  walletId: "wallet",
  title: "Transport",
  scope: "PERIOD" as const,
  currencyCode: "XOF",
  limitAmount: "9007199254740993",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-02-01T00:00:00.000Z",
  idempotencyKey: "budget-test-key",
};
void test("a persisted creation replays by owner/key after archive and rejects changed content without a new create", async () => {
  let row: Record<string, unknown> | null = null;
  let creates = 0,
    guards = 0;
  const service = new BudgetService(
    {
      clientBudget: {
        findUnique: (query: unknown) => {
          assert.ok(JSON.stringify(query).includes('"ownerUserId":"owner"'));
          return Promise.resolve(row);
        },
        create: (query: { data: Record<string, unknown> }) => {
          creates++;
          row = { id: "budget", ...query.data, status: "ARCHIVED" };
          return Promise.resolve(row);
        },
      },
      wallet: { findFirst: () => Promise.resolve({ id: "wallet", currencyCode: "XOF" }) },
    } as never,
    {
      evaluateForClient: () => {
        guards++;
        return Promise.resolve({
          allowed: true,
          mode: "ENABLED",
          servicingEnabled: true,
          newOperationsEnabled: true,
        });
      },
    } as never,
  );
  await service.create("owner", input);
  const replay = await service.create("owner", { ...input, title: " Transport " });
  assert.equal(replay.id, "budget");
  assert.equal(replay.status, "ARCHIVED");
  assert.ok(!("requestHash" in replay));
  await assert.rejects(
    service.create("owner", { ...input, limitAmount: "1" }),
    /another budget request/,
  );
  assert.equal(creates, 1);
  assert.equal(guards, 1);
});
void test("invalid monetary values and replay keys fail before any write or capability lookup", async () => {
  const service = new BudgetService({} as never, {} as never);
  for (const change of [
    { limitAmount: "0" },
    { limitAmount: "1.5" },
    { limitAmount: "9223372036854775808" },
    { idempotencyKey: "short" },
    { idempotencyKey: null },
  ])
    await assert.rejects(
      service.create("owner", { ...input, ...change } as typeof input),
      /inputs are invalid/,
    );
});
