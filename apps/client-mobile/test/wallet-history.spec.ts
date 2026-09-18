import assert from "node:assert/strict";
import test from "node:test";
import type { WalletHistoryEntry } from "../src/api/wallet";
import { filterWalletHistory } from "../src/utils/wallet-history";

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
