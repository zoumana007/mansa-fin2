import assert from "node:assert/strict";
import test from "node:test";
import { NotFoundException } from "@nestjs/common";
import { AnalyticalSplitService } from "../src/transaction-category/analytical-split.service.js";

function harness(entries: { amount: bigint; currencyCode: string; walletId?: string }[]) {
  const writes: string[] = [];
  let scope: unknown;
  const database = {
    analyticalSplitRevision: {
      findFirst: () => Promise.resolve(null),
      create: () => {
        writes.push("revision");
        return Promise.resolve({});
      },
    },
    ledgerEntry: {
      findMany: (query: unknown) => {
        scope = query;
        return Promise.resolve(
          entries.map((entry) => ({
            ...entry,
            account: { wallet: { id: entry.walletId ?? "wallet" } },
          })),
        );
      },
    },
    clientTransactionCategorySplit: {
      deleteMany: () => {
        writes.push("delete");
        return Promise.resolve({ count: 0 });
      },
      createMany: () => {
        writes.push("create");
        return Promise.resolve({ count: 2 });
      },
    },
  };
  const service = new AnalyticalSplitService(
    {
      $transaction: (operation: (db: typeof database) => Promise<unknown>, options: unknown) => {
        assert.deepEqual(options, { isolationLevel: "Serializable" });
        return operation(database);
      },
    } as never,
    {
      evaluateForClient: () => Promise.resolve({ allowed: true, servicingEnabled: true }),
    } as never,
  );
  return { service, writes, scope: () => scope };
}

void test("analytical replacement validates all owned posted debits before replacing categories", async () => {
  const h = harness([
    { amount: 70n, currencyCode: "XOF" },
    { amount: 30n, currencyCode: "XOF" },
  ]);
  const result = await h.service.replace("owner", "transaction", "XOF", [
    { category: "Maison", amount: "60" },
    { category: "Loisirs", amount: "40" },
  ]);
  assert.deepEqual(h.writes, ["revision", "delete", "create"]);
  assert.equal(result[0]?.amount, "60");
  assert.deepEqual(h.scope(), {
    where: {
      transactionId: "transaction",
      direction: "DEBIT",
      status: "POSTED",
      account: { wallet: { ownerUserId: "owner" } },
      transaction: { status: "POSTED" },
    },
    select: {
      amount: true,
      currencyCode: true,
      account: { select: { wallet: { select: { id: true } } } },
    },
  });
});

void test("multi-wallet allocations are rejected before writing an ambiguous revision", async () => {
  const h = harness([
    { amount: 50n, currencyCode: "XOF", walletId: "one" },
    { amount: 50n, currencyCode: "XOF", walletId: "two" },
  ]);
  await assert.rejects(
    h.service.replace("owner", "transaction", "XOF", [{ category: "Maison", amount: "100" }]),
    /wallet-scoped/,
  );
  assert.deepEqual(h.writes, []);
});

void test("missing ownership, currency mismatch and incomplete allocation leave prior splits untouched", async () => {
  const missing = harness([]);
  await assert.rejects(missing.service.replace("owner", "other", "XOF", []), NotFoundException);
  assert.deepEqual(missing.writes, []);
  for (const currency of ["EUR", "XOF"]) {
    const h = harness([{ amount: 100n, currencyCode: "XOF" }]);
    await assert.rejects(
      h.service.replace("owner", "transaction", currency, [{ category: "Maison", amount: "99" }]),
    );
    assert.deepEqual(h.writes, []);
  }
});

void test("an incorrect expected revision rejects before changing saved allocations", async () => {
  const h = harness([{ amount: 100n, currencyCode: "XOF" }]);
  await assert.rejects(
    h.service.replace("owner", "transaction", "XOF", [{ category: "Maison", amount: "100" }], 4),
    /reload/,
  );
  assert.deepEqual(h.writes, []);
});
