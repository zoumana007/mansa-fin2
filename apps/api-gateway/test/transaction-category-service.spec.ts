import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";
import { TransactionCategoryService } from "../src/transaction-category/transaction-category.service.js";
const enabled = { allowed: true, servicingEnabled: true };
void test("combined map sums country activity only within the same currency", async () => {
  const service = new TransactionCategoryService(
    {
      paymentReceipt: {
        groupBy: () =>
          Promise.resolve([
            { countryCode: "ML", currencyCode: "XOF", _sum: { amount: 10n }, _count: { _all: 1 } },
            { countryCode: "ML", currencyCode: "EUR", _sum: { amount: 20n }, _count: { _all: 1 } },
          ]),
      },
      transfer: {
        groupBy: () =>
          Promise.resolve([
            { countryCode: "ML", currencyCode: "XOF", _sum: { amount: 30n }, _count: { _all: 2 } },
          ]),
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(
    await service.homeSpendingCountries("owner", new Date("2027-03-01"), "30", "all"),
    [
      { countryCode: "ML", currencyCode: "XOF", amount: "40", count: 3 },
      { countryCode: "ML", currencyCode: "EUR", amount: "20", count: 1 },
    ],
  );
});
void test("map lists completed internal transfers separately from merchant spending", async () => {
  let where: unknown;
  const service = new TransactionCategoryService(
    {
      transfer: {
        groupBy: (query: { where: unknown }) => {
          where = query.where;
          return Promise.resolve([
            {
              countryCode: "ML",
              currencyCode: "XOF",
              _sum: { amount: 1000n },
              _count: { _all: 1 },
            },
          ]);
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(
    await service.homeSpendingCountries("owner", new Date("2027-03-01"), "7", "transfers"),
    [{ countryCode: "ML", currencyCode: "XOF", amount: "1000", count: 1 }],
  );
  assert.match(
    JSON.stringify(where, (_, value: unknown) =>
      typeof value === "bigint" ? value.toString() : value,
    ),
    /"type":"MANSA_TO_MANSA".*"initiatedByUserId":"owner".*"status":"POSTED"/,
  );
});
void test("map accepts a bounded yearly window and rejects unsupported periods", async () => {
  const now = new Date("2027-03-01T12:00:00.000Z");
  let query: unknown;
  const service = new TransactionCategoryService(
    {
      paymentReceipt: {
        groupBy: (value: unknown) => {
          query = value;
          return Promise.resolve([]);
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  await assert.rejects(service.homeSpendingCountries("owner", now, "9999"), /Invalid map period/);
  assert.equal(query, undefined);
  await service.homeSpendingCountries("owner", now, "365");
  assert.match(JSON.stringify(query), /2026-03-01T12:00:00.000Z/);
});
void test("country detail returns only the exact payer debit entry for a scoped QR receipt", async () => {
  const now = new Date("2027-03-01T12:00:00.000Z");
  let scope: unknown;
  let skip: number | undefined;
  const service = new TransactionCategoryService(
    {
      paymentReceipt: {
        findMany: (query: { where: unknown; take: number; skip?: number }) => {
          scope = query.where;
          skip = query.skip;
          assert.equal(query.take, 3);
          return Promise.resolve([
            {
              amount: 150n,
              currencyCode: "XOF",
              merchantProfile: { tradeName: "Démo" },
              payment: {
                payerWallet: { ledgerAccountId: "payer-wallet" },
                ledgerTransaction: {
                  effectiveAt: now,
                  entries: [
                    { id: "unrelated", accountId: "other-wallet" },
                    { id: "exact-entry", accountId: "payer-wallet" },
                  ],
                },
              },
            },
          ]);
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  await assert.rejects(service.homeCountryPayments("owner", "SN/FR", now), /Invalid country code/);
  assert.deepEqual(await service.homeCountryPayments("owner", "SN", now), [
    {
      entryId: "exact-entry",
      merchantName: "Démo",
      effectiveAt: now.toISOString(),
      currencyCode: "XOF",
      amount: "150",
    },
  ]);
  assert.deepEqual(scope, {
    countryCode: "SN",
    payerUserId: "owner",
    status: "ISSUED",
    amount: { gt: 0n },
    payment: {
      initiatedByUserId: "owner",
      payerWallet: { ownerUserId: "owner" },
      status: "COMPLETED",
      merchantQrCode: { status: "CONSUMED" },
      ledgerTransaction: {
        status: "POSTED",
        effectiveAt: { gte: new Date("2027-01-30T12:00:00.000Z"), lt: now },
      },
    },
  });
  await service.homeCountryPayments("owner", "SN", now, "90", "2", "XOF");
  assert.equal(skip, 6);
  assert.ok("currencyCode" in scope);
  assert.equal(scope.currencyCode, "XOF");
  await assert.rejects(
    service.homeCountryPayments("owner", "SN", now, "30", "-1"),
    /Invalid map history filters/,
  );
});
void test("map groups only the owner's posted QR receipts without returning coordinates or receipt identifiers", async () => {
  const now = new Date("2027-03-01T12:00:00.000Z");
  let grouped: unknown;
  const service = new TransactionCategoryService(
    {
      paymentReceipt: {
        groupBy: (query: unknown) => {
          grouped = query;
          return Promise.resolve([
            {
              countryCode: "ML",
              currencyCode: "XOF",
              _sum: { amount: 9007199254740993n },
              _count: { _all: 2 },
            },
            { countryCode: "FR", currencyCode: "EUR", _sum: { amount: 150n }, _count: { _all: 1 } },
            { countryCode: "??", currencyCode: "XOF", _sum: { amount: 500n }, _count: { _all: 1 } },
          ]);
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.homeSpendingCountries("owner", now), [
    { countryCode: "ML", currencyCode: "XOF", amount: "9007199254740993", count: 2 },
    { countryCode: "FR", currencyCode: "EUR", amount: "150", count: 1 },
  ]);
  assert.deepEqual(grouped, {
    by: ["countryCode", "currencyCode"],
    where: {
      payerUserId: "owner",
      status: "ISSUED",
      payment: {
        initiatedByUserId: "owner",
        payerWallet: { ownerUserId: "owner" },
        status: "COMPLETED",
        merchantQrCode: { status: "CONSUMED" },
        ledgerTransaction: {
          status: "POSTED",
          effectiveAt: { gte: new Date("2027-01-30T12:00:00.000Z"), lt: now },
        },
      },
    },
    _count: { _all: true },
    _sum: { amount: true },
    orderBy: [{ countryCode: "asc" }, { currencyCode: "asc" }],
  });
});
void test("Accueil scopes categories, comparison and posted merchant data to the same server window", async () => {
  const now = new Date("2027-03-01T12:00:00.000Z");
  const start = new Date("2027-01-30T12:00:00.000Z");
  const previous = new Date("2026-12-31T12:00:00.000Z");
  const reads: { where: unknown }[] = [];
  const db = {
    clientTransactionCategory: { findMany: () => Promise.resolve([]) },
    clientTransactionCategorySplit: { findMany: () => Promise.resolve([]) },
    ledgerEntry: {
      findMany: (query: { where: unknown }) => {
        reads.push(query);
        return Promise.resolve([]);
      },
    },
    payment: {
      findMany: (query: { where: unknown }) => {
        reads.push(query);
        return Promise.resolve([]);
      },
    },
  };
  const service = new TransactionCategoryService(
    db as never,
    {
      evaluateForClient: (userId: string, capability: string) => {
        assert.equal(userId, "owner");
        assert.equal(capability, "spendingAnalysis");
        return Promise.resolve(enabled);
      },
    } as never,
  );
  assert.deepEqual(await service.homeAnalysis("owner", now), {
    currentStart: start.toISOString(),
    previousStart: previous.toISOString(),
    end: now.toISOString(),
    categories: [],
    comparison: [],
    merchants: [],
  });
  assert.deepEqual(
    reads.map(({ where }) => where),
    [
      {
        status: "POSTED",
        direction: "DEBIT",
        account: { wallet: { ownerUserId: "owner" } },
        transaction: { status: "POSTED", effectiveAt: { gte: start, lt: now } },
      },
      {
        status: "POSTED",
        direction: "DEBIT",
        account: { wallet: { ownerUserId: "owner" } },
        transaction: { status: "POSTED", effectiveAt: { gte: previous, lt: now } },
      },
      {
        initiatedByUserId: "owner",
        status: "COMPLETED",
        payerWallet: { ownerUserId: "owner" },
        payeeWallet: { merchantProfile: { isNot: null } },
        ledgerTransaction: { status: "POSTED", effectiveAt: { gte: start, lt: now } },
      },
    ],
  );
  const denied = new TransactionCategoryService(
    {} as never,
    { evaluateForClient: () => Promise.resolve({ ...enabled, servicingEnabled: false }) } as never,
  );
  await assert.rejects(denied.homeAnalysis("owner", now), ConflictException);
});
void test("transaction categories remain private and only apply to an owned transaction", async () => {
  let where: unknown;
  const service = new TransactionCategoryService(
    {
      ledgerEntry: {
        findFirst: (value: unknown) => {
          where = value;
          return Promise.resolve(null);
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  await assert.rejects(
    service.set("user-a", "transaction-a", "transport"),
    (error: unknown) => error instanceof ConflictException,
  );
  assert.deepEqual(where, {
    where: {
      transactionId: "transaction-a",
      direction: "DEBIT",
      status: "POSTED",
      account: { wallet: { ownerUserId: "user-a" } },
      transaction: { status: "POSTED" },
    },
    select: { transactionId: true },
  });
});

void test("spending summary only aggregates posted debits from the owner's wallet", async () => {
  let entryQuery: unknown;
  const service = new TransactionCategoryService(
    {
      clientTransactionCategory: {
        findMany: () =>
          Promise.resolve([{ transactionId: "transaction-a", category: "transport" }]),
      },
      clientTransactionCategorySplit: { findMany: () => Promise.resolve([]) },
      ledgerEntry: {
        findMany: (value: unknown) => {
          entryQuery = value;
          return Promise.resolve([
            { transactionId: "transaction-a", amount: 1200n, currencyCode: "XOF" },
          ]);
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.summary("user-a"), [
    { category: "transport", currencyCode: "XOF", amount: "1200" },
  ]);
  assert.deepEqual(entryQuery, {
    where: {
      status: "POSTED",
      direction: "DEBIT",
      account: { wallet: { ownerUserId: "user-a" } },
      transaction: { status: "POSTED" },
    },
    select: { transactionId: true, amount: true, currencyCode: true },
  });
});

void test("period comparison separates the last thirty days from the preceding thirty days", async () => {
  const now = new Date("2027-03-01T00:00:00.000Z");
  let entryQuery: unknown;
  const service = new TransactionCategoryService(
    {
      ledgerEntry: {
        findMany: (value: unknown) => {
          entryQuery = value;
          return Promise.resolve([
            {
              amount: 1_200n,
              currencyCode: "XOF",
              transaction: { effectiveAt: new Date("2027-02-15T00:00:00.000Z") },
            },
            {
              amount: 800n,
              currencyCode: "XOF",
              transaction: { effectiveAt: new Date("2027-01-15T00:00:00.000Z") },
            },
          ]);
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.periodComparison("user-a", now), [
    {
      currencyCode: "XOF",
      currentAmount: "1200",
      previousAmount: "800",
      differenceAmount: "400",
      averageDailyAmount: "40",
    },
  ]);
  assert.deepEqual(entryQuery, {
    where: {
      status: "POSTED",
      direction: "DEBIT",
      account: { wallet: { ownerUserId: "user-a" } },
      transaction: {
        status: "POSTED",
        effectiveAt: { gte: new Date("2026-12-31T00:00:00.000Z"), lt: now },
      },
    },
    select: { amount: true, currencyCode: true, transaction: { select: { effectiveAt: true } } },
  });
});

void test("merchant summary only aggregates the client's completed payments to known merchants", async () => {
  let paymentQuery: unknown;
  const service = new TransactionCategoryService(
    {
      clientSubscriptionCandidateDecision: { findMany: () => Promise.resolve([]) },
      payment: {
        findMany: (value: unknown) => {
          paymentQuery = value;
          return Promise.resolve([
            {
              amount: 1_200n,
              currencyCode: "XOF",
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Marché Mansa" } },
            },
            {
              amount: 800n,
              currencyCode: "XOF",
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Marché Mansa" } },
            },
          ]);
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.merchantSummary("user-a"), [
    { merchantId: "merchant-a", merchantName: "Marché Mansa", currencyCode: "XOF", amount: "2000" },
  ]);
  assert.deepEqual(paymentQuery, {
    where: {
      initiatedByUserId: "user-a",
      status: "COMPLETED",
      payeeWallet: { merchantProfile: { isNot: null } },
    },
    select: {
      amount: true,
      currencyCode: true,
      payeeWallet: { select: { merchantProfile: { select: { id: true, tradeName: true } } } },
    },
  });
});

void test("subscription detection remains an estimate based on repeated completed merchant payments", async () => {
  const service = new TransactionCategoryService(
    {
      clientSubscriptionCandidateDecision: { findMany: () => Promise.resolve([]) },
      payment: {
        findMany: () =>
          Promise.resolve([
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-02-28T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-01-30T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
          ]),
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.subscriptionCandidates("user-a"), [
    {
      merchantId: "merchant-a",
      merchantName: "Mansa Plus",
      currencyCode: "XOF",
      amount: "3000",
      lastChargedAt: "2027-02-28T00:00:00.000Z",
      nextExpectedAt: "2027-03-29T00:00:00.000Z",
      observations: 2,
      cadence: "MONTHLY",
      confidence: "LOW",
      decision: null,
    },
  ]);
});

void test("subscription detection tolerates a small amount variation only after recurring timing is proven", async () => {
  const service = new TransactionCategoryService(
    {
      clientSubscriptionCandidateDecision: { findMany: () => Promise.resolve([]) },
      payment: {
        findMany: () =>
          Promise.resolve([
            {
              amount: 3_050n,
              currencyCode: "XOF",
              completedAt: new Date("2027-03-30T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-02-28T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-01-30T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
          ]),
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.subscriptionCandidates("user-a"), [
    {
      merchantId: "merchant-a",
      merchantName: "Mansa Plus",
      currencyCode: "XOF",
      amount: "3000",
      lastChargedAt: "2027-03-30T00:00:00.000Z",
      nextExpectedAt: "2027-04-29T00:00:00.000Z",
      observations: 3,
      cadence: "MONTHLY",
      confidence: "MEDIUM",
      decision: null,
    },
  ]);
});

void test("subscription detection rejects large amount changes despite monthly timing", async () => {
  const service = new TransactionCategoryService(
    {
      clientSubscriptionCandidateDecision: { findMany: () => Promise.resolve([]) },
      payment: {
        findMany: () =>
          Promise.resolve([
            {
              amount: 5_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-03-30T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-02-28T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-01-30T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
          ]),
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.subscriptionCandidates("user-a"), []);
});

void test("confirmed subscription overview keeps exact amounts and upcoming date windows", async () => {
  const service = new TransactionCategoryService(
    {
      clientSubscriptionCandidateDecision: {
        findMany: () =>
          Promise.resolve([
            { merchantId: "merchant-a", currencyCode: "XOF", decision: "CONFIRMED" },
          ]),
      },
      payment: {
        findMany: () =>
          Promise.resolve([
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-02-28T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-01-30T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
          ]),
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(
    await service.subscriptionOverview("user-a", new Date("2027-03-01T00:00:00.000Z")),
    [
      {
        currencyCode: "XOF",
        estimatedMonthlyAmount: "3000",
        estimatedAnnualAmount: "36000",
        dueIn7Days: 0,
        dueIn30Days: 1,
        dueIn90Days: 1,
      },
    ],
  );
});

void test("subscription price increases require three stable monthly reference payments", async () => {
  const service = new TransactionCategoryService(
    {
      payment: {
        findMany: () =>
          Promise.resolve([
            {
              amount: 3_600n,
              currencyCode: "XOF",
              completedAt: new Date("2027-04-30T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-03-30T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-02-28T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-01-30T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
          ]),
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.subscriptionPriceChanges("user-a"), [
    {
      merchantId: "merchant-a",
      merchantName: "Mansa Plus",
      currencyCode: "XOF",
      previousAmount: "3000",
      currentAmount: "3600",
      increaseBasisPoints: "2000",
      chargedAt: "2027-04-30T00:00:00.000Z",
      confidence: "MEDIUM",
      status: "POSSIBLE_INCREASE",
    },
  ]);
});

void test("unusual spending is conservative and compares a merchant payment with three prior payments", async () => {
  const service = new TransactionCategoryService(
    {
      payment: {
        findMany: () =>
          Promise.resolve([
            {
              amount: 9_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-03-01T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2027-02-01T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 2_500n,
              currencyCode: "XOF",
              completedAt: new Date("2027-01-01T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
            {
              amount: 3_000n,
              currencyCode: "XOF",
              completedAt: new Date("2026-12-01T00:00:00.000Z"),
              payeeWallet: { merchantProfile: { id: "merchant-a", tradeName: "Mansa Plus" } },
            },
          ]),
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.unusualMerchantSpending("user-a"), [
    {
      merchantId: "merchant-a",
      merchantName: "Mansa Plus",
      currencyCode: "XOF",
      amount: "9000",
      typicalAmount: "3000",
      chargedAt: "2027-03-01T00:00:00.000Z",
      baselineObservations: 3,
      increaseBasisPoints: "20000",
      confidence: "MEDIUM",
      reason: "AMOUNT_AT_LEAST_THREE_TIMES_TYPICAL",
    },
  ]);
});
