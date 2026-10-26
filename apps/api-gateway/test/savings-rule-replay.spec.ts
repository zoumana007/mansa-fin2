import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { SavingsService } from "../src/savings/savings.service.js";
const input = {
  sourceWalletId: "source",
  amount: "100",
  frequency: "WEEKLY" as const,
  firstExecutionAt: "2000-01-01T00:00:00.000Z",
  idempotencyKey: "savings-rule-replay",
};
const hash = createHash("sha256")
  .update(
    JSON.stringify([
      input.sourceWalletId,
      input.amount,
      input.frequency,
      input.firstExecutionAt,
      undefined,
      undefined,
      undefined,
    ]),
  )
  .digest("hex");
const saved = {
  id: "rule",
  requestHash: hash,
  status: "PAUSED",
  nextExecutionAt: new Date("2000-01-08T00:00:00.000Z"),
};
function service(owner = true, existing: typeof saved | null = saved) {
  let writes = 0,
    guards = 0;
  return {
    writes: () => writes,
    guards: () => guards,
    value: new SavingsService(
      {
        clientSavingsVault: {
          findFirst: (query: { where: { ownerUserId: string } }) => {
            assert.equal(query.where.ownerUserId, "owner");
            return Promise.resolve(
              owner
                ? {
                    id: "vault",
                    status: "PAUSED",
                    wallet: { countryCode: "ML", environment: "SANDBOX" },
                  }
                : null,
            );
          },
        },
        clientSavingsRule: { findUnique: () => Promise.resolve(existing) },
        $transaction: () => {
          writes++;
          throw Error("must not mutate");
        },
      } as never,
      {
        evaluate: () => {
          guards++;
          throw Error("must not start new operation");
        },
      } as never,
      {} as never,
    ),
  };
}
void test("an owned rule replays after its first date and vault pause without a write or a new funding check", async () => {
  const s = service();
  assert.equal(await s.value.createRule("owner", "vault", input), saved);
  assert.equal(s.writes(), 0);
  assert.equal(s.guards(), 0);
});
void test("same key with changed schedule or amount is rejected, not reinterpreted as a replay", async () => {
  const s = service();
  for (const changed of [
    { ...input, amount: "101" },
    { ...input, firstExecutionAt: "2030-01-01T00:00:00.000Z" },
  ])
    await assert.rejects(s.value.createRule("owner", "vault", changed), /another request/);
  assert.equal(s.writes(), 0);
});
void test("replay still requires vault ownership; an unknown key goes through live creation checks", async () => {
  const denied = service(false);
  await assert.rejects(denied.value.createRule("owner", "vault", input), /not found/);
  const fresh = service(true, null);
  await assert.rejects(
    fresh.value.createRule("owner", "vault", input),
    /must not start new operation/,
  );
  assert.equal(fresh.guards(), 1);
  assert.equal(fresh.writes(), 0);
});
