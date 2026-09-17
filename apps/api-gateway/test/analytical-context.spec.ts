import assert from "node:assert/strict";
import test from "node:test";
import { AnalyticalSplitService } from "../src/transaction-category/analytical-split.service.js";

function harness(
  entries: { amount: bigint; currencyCode: string; walletId: string }[],
  allowed = true,
) {
  let ledgerQuery: unknown;
  let revisionQuery: unknown;
  let transactions = 0;
  const db = {
    ledgerEntry: {
      findMany: (query: unknown) => {
        ledgerQuery = query;
        return Promise.resolve(
          entries.map((entry) => ({ ...entry, account: { wallet: { id: entry.walletId } } })),
        );
      },
    },
    analyticalSplitRevision: {
      findFirst: (query: unknown) => {
        revisionQuery = query;
        return Promise.resolve(null);
      },
    },
  };
  const service = new AnalyticalSplitService(
    {
      $transaction: (operation: (database: typeof db) => Promise<unknown>, options: unknown) => {
        transactions++;
        assert.deepEqual(options, { isolationLevel: "RepeatableRead" });
        return operation(db);
      },
    } as never,
    { evaluateForClient: () => Promise.resolve({ allowed, servicingEnabled: allowed }) } as never,
  );
  return { service, query: () => ({ ledgerQuery, revisionQuery, transactions }) };
}

void test("context sums all owned debits and reads the revision in the same snapshot", async () => {
  const h = harness([
    { amount: 70n, currencyCode: "XOF", walletId: "wallet" },
    { amount: 30n, currencyCode: "XOF", walletId: "wallet" },
  ]);
  assert.deepEqual(await h.service.context("owner", "tx"), {
    baseAmount: "100",
    currencyCode: "XOF",
    revision: null,
  });
  assert.deepEqual(h.query().ledgerQuery, {
    where: {
      transactionId: "tx",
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
  assert.deepEqual(h.query().revisionQuery, {
    where: { ownerUserId: "owner", transactionId: "tx" },
    select: { version: true, allocations: true, currencyCode: true },
    orderBy: { version: "desc" },
  });
});

void test("context rejects inaccessible, multi-wallet and mixed-currency transactions", async () => {
  for (const entries of [
    [],
    [
      { amount: 50n, currencyCode: "XOF", walletId: "a" },
      { amount: 50n, currencyCode: "XOF", walletId: "b" },
    ],
    [
      { amount: 50n, currencyCode: "XOF", walletId: "a" },
      { amount: 50n, currencyCode: "EUR", walletId: "a" },
    ],
  ]) {
    const h = harness(entries);
    await assert.rejects(h.service.context("owner", "tx"));
    assert.equal(h.query().revisionQuery, undefined);
  }
});

void test("Control capability denial prevents any analytical context data access", async () => {
  const h = harness([], false);
  await assert.rejects(h.service.context("owner", "tx"));
  assert.equal(h.query().transactions, 0);
});
