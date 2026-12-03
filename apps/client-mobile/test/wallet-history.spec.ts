import assert from "node:assert/strict";
import test from "node:test";
import type { WalletHistoryEntry } from "../src/api/wallet";
import {
  activityBalanceChanged,
  activityEntryAtOffset,
  filterWalletHistory,
  resolveActivityEntryIntent,
} from "../src/utils/wallet-history";

const entries: WalletHistoryEntry[] = [
  {
    id: "credit",
    direction: "CREDIT",
    amount: "2500",
    currencyCode: "XOF",
    label: "Salaire",
    reference: "ref-credit",
    createdAt: "2026-09-01T10:00:00.000Z",
    transaction: {
      id: "tx-credit",
      type: "SALARY",
      description: "Salaire septembre",
      effectiveAt: "2026-09-01T10:00:00.000Z",
      postedAt: null,
      businessReference: null,
      personalNote: {
        id: "note-credit",
        transactionId: "tx-credit",
        body: "Remboursement de septembre",
        createdAt: "2026-09-01T10:00:00.000Z",
        updatedAt: "2026-09-01T10:00:00.000Z",
      },
      personalTags: [
        {
          id: "tag-credit",
          transactionId: "tx-credit",
          tag: "travail",
          createdAt: "2026-09-01T10:00:00.000Z",
        },
      ],
    },
  },
  {
    id: "debit",
    direction: "DEBIT",
    amount: "300",
    currencyCode: "XOF",
    label: "Paiement",
    reference: "ref-debit",
    createdAt: "2026-08-20T10:00:00.000Z",
    transaction: {
      id: "tx-debit",
      type: "PAYMENT",
      description: "Marchand Mansa",
      effectiveAt: "2026-08-20T10:00:00.000Z",
      postedAt: null,
      businessReference: null,
    },
  },
];

void test("activity shortcut waits for verified history and resolves only its exact entry once", () => {
  assert.equal(resolveActivityEntryIntent("credit", null, null), null);
  assert.deepEqual(resolveActivityEntryIntent("credit", null, entries), {
    entryId: "credit",
    entry: entries[0],
  });
  assert.equal(resolveActivityEntryIntent("credit", "credit", [...entries].reverse()), null);
  assert.deepEqual(resolveActivityEntryIntent("missing", null, entries), {
    entryId: "missing",
    entry: null,
  });
  assert.equal(resolveActivityEntryIntent(null, null, entries), null);
  assert.equal(resolveActivityEntryIntent("debit", "credit", entries)?.entry?.id, "debit");
});

void test("activity feedback never fires for missing data, unchanged balances or a currency switch", () => {
  const base = { amount: "20", currency: "XOF", exact: undefined };
  assert.equal(activityBalanceChanged(null, base), false);
  assert.equal(activityBalanceChanged(base, { ...base, amount: undefined }), false);
  assert.equal(activityBalanceChanged(base, { ...base, currency: "EUR", amount: "5" }), false);
  assert.equal(activityBalanceChanged(base, base), false);
  assert.equal(activityBalanceChanged(base, { ...base, amount: "19" }), true);
  assert.equal(
    activityBalanceChanged(base, {
      ...base,
      exact: { version: 1, unit: "MINOR_UNIT", numerator: "200001", denominator: "10000" },
    }),
    true,
  );
});

void test("activity uses whole-scroll coordinates across months and chooses the actual preceding row", () => {
  const groups = [
    { key: "sept", entries: [{ id: "s1" }, { id: "s2" }] },
    { key: "aug", entries: [{ id: "a1" }, { id: "a2" }] },
  ];
  const months = new Map([
    ["sept", 250],
    ["aug", 650],
  ]);
  const rows = new Map([
    ["s1", 30],
    ["s2", 140],
    ["a1", 30],
    ["a2", 140],
  ]);
  for (const [offset, expected] of [
    [0, null],
    [279, null],
    [280, "s1"],
    [400, "s2"],
    [670, "s2"],
    [680, "a1"],
    [790, "a2"],
    [450, "s2"],
  ] as const)
    assert.equal(activityEntryAtOffset(groups, months, rows, offset), expected);
  assert.equal(activityEntryAtOffset(groups, new Map([["sept", 250]]), rows, 790), "s2");
});

void test("activity search includes known category, date, rail and status without accent sensitivity", () => {
  const debit = entries[1];
  assert.ok(debit);
  const sample: WalletHistoryEntry = {
    ...debit,
    operation: {
      kind: "PAYMENT",
      reference: "pay-1",
      status: "REVERSED",
      feeAmount: "0",
      receiptReference: "rec-1",
    },
  };
  for (const query of ["alimentation", "2026-08-20", "REVERSED", "rec-1", "payment", "marchánd"]) {
    const result = filterWalletHistory([sample], {
      categories: { "tx-debit": { category: "Alimentátion" } },
      direction: "ALL",
      operationType: "ALL",
      periodDays: null,
      sort: "NEWEST",
      query,
    });
    assert.deepEqual(
      result.map(({ id }) => id),
      ["debit"],
    );
  }
});

void test("wallet history filters by direction, period, type and search", () => {
  const result = filterWalletHistory(
    entries,
    {
      direction: "CREDIT",
      operationType: "SALARY",
      periodDays: 30,
      query: "septembre",
      sort: "NEWEST",
    },
    new Date("2026-09-08T10:00:00.000Z"),
  );
  assert.deepEqual(
    result.map((entry) => entry.id),
    ["credit"],
  );
});

void test("wallet history sorts minor units without Number precision loss", () => {
  const result = filterWalletHistory(entries, {
    direction: "ALL",
    operationType: "ALL",
    periodDays: null,
    query: "",
    sort: "AMOUNT_ASC",
  });
  assert.deepEqual(
    result.map((entry) => entry.id),
    ["debit", "credit"],
  );
});

void test("wallet history search includes private notes and tags", () => {
  const byNote = filterWalletHistory(entries, {
    direction: "ALL",
    operationType: "ALL",
    periodDays: null,
    query: "remboursement",
    sort: "NEWEST",
  });
  const byTag = filterWalletHistory(entries, {
    direction: "ALL",
    operationType: "ALL",
    periodDays: null,
    query: "travail",
    sort: "NEWEST",
  });
  assert.deepEqual(
    byNote.map(({ id }) => id),
    ["credit"],
  );
  assert.deepEqual(
    byTag.map(({ id }) => id),
    ["credit"],
  );
});
