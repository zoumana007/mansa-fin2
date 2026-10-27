import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { BudgetService } from "./support/budget-service.js";

const merchantId = "11111111-1111-4111-8111-111111111111";
const enabled = {
  evaluateForClient: () =>
    Promise.resolve({
      allowed: true,
      mode: "ENABLED",
      servicingEnabled: true,
      newOperationsEnabled: true,
    }),
};
const input = {
  title: "Épicerie",
  scope: "MERCHANT" as const,
  scopeValue: merchantId,
  walletId: "wallet-a",
  currencyCode: "XOF",
  limitAmount: "100",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-02-01T00:00:00.000Z",
};

void test("historical named-merchant creation can still replay without a new operation or remapping", async () => {
  const legacy = { ...input, scopeValue: "Ancienne épicerie", idempotencyKey: "legacy-budget-key" };
  const requestHash = createHash("sha256")
    .update(
      JSON.stringify([
        legacy.walletId,
        legacy.title,
        legacy.scope,
        legacy.scopeValue,
        legacy.currencyCode,
        legacy.limitAmount,
        legacy.periodStart,
        legacy.periodEnd,
      ]),
    )
    .digest("hex");
  const service = new BudgetService(
    {
      clientBudget: {
        findUnique: () =>
          Promise.resolve({
            id: "legacy",
            scope: "MERCHANT",
            scopeValue: legacy.scopeValue,
            status: "ARCHIVED",
            requestHash,
          }),
      },
    } as never,
    {} as never,
  );
  const result = await service.create("owner", legacy);
  assert.equal(result.id, "legacy");
  assert.equal(result.scopeValue, legacy.scopeValue);
  assert.equal(result.status, "ARCHIVED");
  assert.ok(!("requestHash" in result));
});

void test("merchant discovery rejects invalid cursors and disabled capability before reading a wallet", async () => {
  const service = new BudgetService(
    {} as never,
    { evaluateForClient: () => Promise.resolve({ allowed: false }) } as never,
  );
  await assert.rejects(service.merchants("owner", "wallet-a", "invalid"), /cursor/);
  await assert.rejects(service.merchants("owner", "wallet-a"));
});

void test("merchant creation requires an exact known merchant paid from the owned source wallet", async () => {
  let query: unknown;
  let writes = 0;
  let found = false;
  const service = new BudgetService(
    {
      wallet: { findFirst: () => Promise.resolve({ id: "wallet-a", currencyCode: "XOF" }) },
      merchantProfile: {
        findFirst: (value: unknown) => {
          query = value;
          return Promise.resolve(found ? { id: merchantId } : null);
        },
      },
      clientBudget: {
        create: () => {
          writes++;
          return Promise.resolve({ id: "budget" });
        },
      },
    } as never,
    enabled as never,
  );
  await assert.rejects(service.create("owner", { ...input, scopeValue: "Épicerie" }), /inputs/);
  await assert.rejects(service.create("owner", input), /merchant is not available/);
  assert.equal(writes, 0);
  found = true;
  await service.create("owner", input);
  assert.equal(writes, 1);
  assert.deepEqual(query, {
    where: {
      id: merchantId,
      settlementWallet: {
        incomingPayments: {
          some: {
            payerWalletId: "wallet-a",
            status: "COMPLETED",
            ledgerTransaction: {
              status: "POSTED",
              entries: {
                some: {
                  status: "POSTED",
                  direction: "DEBIT",
                  account: { wallet: { id: "wallet-a" } },
                },
              },
            },
          },
        },
      },
    },
    select: { id: true },
  });
});

void test("merchant budgets sum exact Ledger debits, not Payment.amount or category allocations", async () => {
  const payment = {
    status: "COMPLETED",
    payerWalletId: "wallet-a",
    currencyCode: "XOF",
    payeeWallet: { merchantProfile: { id: merchantId } },
  };
  const entry = (p: unknown, amount = 0n, fractionalAtoms = 5000) => ({
    transactionId: "tx",
    amount,
    fractionalAtoms,
    currencyCode: "XOF",
    account: { wallet: { id: "wallet-a" } },
    transaction: { effectiveAt: new Date("2027-01-15"), payment: p },
  });
  const entries = [entry(payment), entry(payment)];
  const service = new BudgetService(
    {
      clientBudget: {
        findMany: () =>
          Promise.resolve([
            {
              ...input,
              id: "budget",
              limitAmount: 100n,
              periodStart: new Date(input.periodStart),
              periodEnd: new Date(input.periodEnd),
            },
          ]),
      },
      clientTransactionCategory: { findMany: () => Promise.resolve([]) },
      clientTransactionCategorySplit: {
        findMany: () =>
          Promise.resolve([
            { transactionId: "tx", amount: 999n, currencyCode: "XOF", category: "Other" },
          ]),
      },
      ledgerEntry: { findMany: () => Promise.resolve(entries) },
    } as never,
    enabled as never,
  );
  assert.equal((await service.usage("owner"))[0]?.spentAmount, "1");
  entries.pop();
  const fractional = (await service.usage("owner"))[0];
  assert.deepEqual(fractional?.exactSpentAmount, {
    version: 1,
    unit: "MINOR_UNIT",
    numerator: "1",
    denominator: "2",
  });
  for (const incompatible of [
    null,
    { ...payment, status: "INITIATED" },
    { ...payment, payerWalletId: "other" },
    { ...payment, currencyCode: "EUR" },
    { ...payment, payeeWallet: { merchantProfile: null } },
    { ...payment, payeeWallet: { merchantProfile: { id: "other-merchant" } } },
  ]) {
    entries.splice(0, entries.length, entry(incompatible));
    assert.equal((await service.usage("owner"))[0]?.spentAmount, "0");
  }
});

void test("legacy free-text merchant budgets stay unresolved rather than returning invented zero usage", async () => {
  const service = new BudgetService(
    {
      clientBudget: {
        findMany: () => Promise.resolve([{ ...input, scopeValue: "Épicerie", id: "legacy" }]),
      },
    } as never,
    enabled as never,
  );
  assert.deepEqual(await service.usage("owner"), []);
});

void test("merchant discovery verifies wallet ownership before any merchant lookup", async () => {
  const service = new BudgetService(
    {
      wallet: {
        findFirst: (query: unknown) => {
          assert.deepEqual(query, {
            where: { id: "foreign", ownerUserId: "owner", status: "ACTIVE" },
            select: { id: true },
          });
          return Promise.resolve(null);
        },
      },
    } as never,
    enabled as never,
  );
  await assert.rejects(service.merchants("owner", "foreign"), /wallet is not available/);
});

void test("merchant discovery projects only public names and ids with bounded stable keyset pagination", async () => {
  let query: unknown;
  const rows = Array.from({ length: 101 }, (_, i) => ({
    id: `11111111-1111-4111-8111-${String(i).padStart(12, "0")}`,
    tradeName: "Même nom",
    ownerUserId: "private",
  }));
  const service = new BudgetService(
    {
      wallet: { findFirst: () => Promise.resolve({ id: "wallet-a" }) },
      merchantProfile: {
        findMany: (value: unknown) => {
          query = value;
          return Promise.resolve(rows);
        },
      },
    } as never,
    enabled as never,
  );
  const result = await service.merchants("owner", "wallet-a", merchantId);
  assert.equal(result.items.length, 100);
  assert.equal(result.nextCursor, rows[99]?.id);
  assert.ok(result.items[0]);
  assert.deepEqual(Object.keys(result.items[0]), ["id", "name"]);
  assert.deepEqual(query, {
    where: {
      id: { gt: merchantId },
      settlementWallet: {
        incomingPayments: {
          some: {
            payerWalletId: "wallet-a",
            status: "COMPLETED",
            ledgerTransaction: {
              status: "POSTED",
              entries: {
                some: {
                  status: "POSTED",
                  direction: "DEBIT",
                  account: { wallet: { id: "wallet-a" } },
                },
              },
            },
          },
        },
      },
    },
    select: { id: true, tradeName: true },
    orderBy: { id: "asc" },
    take: 101,
  });
});
