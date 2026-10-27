import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "./support/budget-service.js";
const groupId = "11111111-1111-4111-8111-111111111111";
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
  title: "Vacances",
  scope: "GROUP" as const,
  scopeValue: groupId,
  walletId: "wallet",
  currencyCode: "XOF",
  limitAmount: "100",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-02-01T00:00:00.000Z",
};

void test("group budget creation requires membership and matching source environment, not a group name", async () => {
  let found = false;
  let writes = 0;
  const service = new BudgetService(
    {
      wallet: {
        findFirst: () =>
          Promise.resolve({ id: "wallet", currencyCode: "XOF", environment: "SANDBOX" }),
      },
      expenseGroup: {
        findFirst: (query: unknown) => {
          assert.deepEqual(query, {
            where: {
              id: groupId,
              environment: "SANDBOX",
              memberships: { some: { userId: "owner" } },
            },
            select: { id: true },
          });
          return Promise.resolve(found ? { id: groupId } : null);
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
  await assert.rejects(service.create("owner", { ...input, scopeValue: "Vacances" }), /inputs/);
  await assert.rejects(service.create("owner", input), /group is not available/);
  assert.equal(writes, 0);
  found = true;
  await service.create("owner", input);
  assert.equal(writes, 1);
});

function fixture(member = true) {
  let ledgerReads = 0;
  const entries = [
    {
      transactionId: "tx",
      amount: 0n,
      fractionalAtoms: 5000,
      currencyCode: "XOF",
      account: { wallet: { id: "wallet" } },
      transaction: {
        effectiveAt: new Date("2027-01-15"),
        environment: "SANDBOX",
        payment: null,
        expenseShares: [
          { expenseGroupId: groupId, environment: "SANDBOX" },
          { expenseGroupId: groupId, environment: "SANDBOX" },
        ],
      },
    },
  ];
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
      expenseGroup: {
        findMany: (query: unknown) => {
          assert.deepEqual(query, {
            where: { id: { in: [groupId] }, memberships: { some: { userId: "owner" } } },
            select: { id: true, environment: true },
          });
          return Promise.resolve(member ? [{ id: groupId, environment: "SANDBOX" }] : []);
        },
      },
      clientTransactionCategory: { findMany: () => Promise.resolve([]) },
      clientTransactionCategorySplit: {
        findMany: () =>
          Promise.resolve([
            { transactionId: "tx", amount: 999n, currencyCode: "XOF", category: "Other" },
          ]),
      },
      ledgerEntry: {
        findMany: (query: unknown) => {
          ledgerReads++;
          assert.ok(JSON.stringify(query).includes('"creatorUserId":"owner"'));
          assert.ok(JSON.stringify(query).includes('"memberships":{"some":{"userId":"owner"}}'));
          return Promise.resolve(entries);
        },
      },
    } as never,
    enabled as never,
  );
  return { service, entries, ledgerReads: () => ledgerReads };
}

void test("group usage counts the exact owned debit once even with repeated links, never declared shares", async () => {
  const f = fixture();
  const result = (await f.service.usage("owner"))[0];
  assert.ok(result);
  assert.deepEqual(result.exactSpentAmount, {
    version: 1,
    unit: "MINOR_UNIT",
    numerator: "1",
    denominator: "2",
  });
  assert.deepEqual(result.exactRemainingAmount, {
    version: 1,
    unit: "MINOR_UNIT",
    numerator: "199",
    denominator: "2",
  });
});

void test("group usage excludes unlinked, foreign-group, foreign-environment, other-wallet and out-of-period entries", async () => {
  for (const scenario of [
    "unlinked",
    "foreign-group",
    "foreign-environment",
    "share-environment",
    "wallet",
    "currency",
    "date",
  ]) {
    const f = fixture();
    const entry = f.entries[0];
    assert.ok(entry);
    if (scenario === "unlinked") entry.transaction.expenseShares = [];
    if (scenario === "foreign-group")
      entry.transaction.expenseShares = [{ expenseGroupId: "other", environment: "SANDBOX" }];
    if (scenario === "foreign-environment") entry.transaction.environment = "PRODUCTION";
    if (scenario === "share-environment")
      entry.transaction.expenseShares = [{ expenseGroupId: groupId, environment: "PRODUCTION" }];
    if (scenario === "wallet") entry.account.wallet.id = "other";
    if (scenario === "currency") entry.currencyCode = "EUR";
    if (scenario === "date") entry.transaction.effectiveAt = new Date("2027-03-01");
    assert.equal((await f.service.usage("owner"))[0]?.spentAmount, "0", scenario);
  }
});

void test("membership revocation removes group usage instead of returning a misleading zero or reading Ledger", async () => {
  const f = fixture(false);
  assert.deepEqual(await f.service.usage("owner"), []);
  assert.equal(f.ledgerReads(), 0);
});

void test("legacy named groups stay unresolved without scanning group data", async () => {
  const service = new BudgetService(
    {
      clientBudget: {
        findMany: () => Promise.resolve([{ ...input, scopeValue: "Vacances", id: "legacy" }]),
      },
    } as never,
    enabled as never,
  );
  assert.deepEqual(await service.usage("owner"), []);
});

void test("group selector refuses foreign wallets and invalid cursors before reading groups", async () => {
  const service = new BudgetService(
    {
      wallet: {
        findFirst: (query: unknown) => {
          assert.deepEqual(query, {
            where: { id: "foreign", ownerUserId: "owner", status: "ACTIVE" },
            select: { id: true, environment: true },
          });
          return Promise.resolve(null);
        },
      },
    } as never,
    enabled as never,
  );
  await assert.rejects(service.groups("owner", "foreign"), /wallet/);
  await assert.rejects(service.groups("owner", "foreign", "invalid"), /cursor/);
});

void test("group selector uses bounded private membership/environment filtering and stable pagination", async () => {
  const rows = Array.from({ length: 101 }, (_, i) => ({
    id: `11111111-1111-4111-8111-${String(i).padStart(12, "0")}`,
    name: "Groupe",
    ownerUserId: "private",
  }));
  const service = new BudgetService(
    {
      wallet: { findFirst: () => Promise.resolve({ id: "wallet", environment: "SANDBOX" }) },
      expenseGroup: {
        findMany: (query: unknown) => {
          assert.deepEqual(query, {
            where: {
              id: { gt: groupId },
              environment: "SANDBOX",
              memberships: { some: { userId: "owner" } },
            },
            select: { id: true, name: true },
            orderBy: { id: "asc" },
            take: 101,
          });
          return Promise.resolve(rows);
        },
      },
    } as never,
    enabled as never,
  );
  const result = await service.groups("owner", "wallet", groupId);
  assert.equal(result.items.length, 100);
  assert.equal(result.nextCursor, rows[99]?.id);
  assert.ok(result.items[0]);
  assert.deepEqual(Object.keys(result.items[0]), ["id", "name"]);
});
