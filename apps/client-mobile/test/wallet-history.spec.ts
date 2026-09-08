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
