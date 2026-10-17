import assert from "node:assert/strict";
import test from "node:test";
import {
  assertExactProjection,
  exactMinorAtoms,
  formatWalletAmount,
  type ExactMinorAmount,
} from "../src/api/wallet-exact";
import {
  getWalletSnapshot,
  validateHistoryPrecision,
  type WalletHistoryEntry,
} from "../src/api/wallet";
import { filterWalletHistory } from "../src/utils/wallet-history";

const exact = (numerator: string, denominator = "1"): ExactMinorAmount => ({
  version: 1,
  unit: "MINOR_UNIT",
  numerator,
  denominator,
});
const entry = (id: string, numerator: string): WalletHistoryEntry => ({
  id,
  direction: "CREDIT",
  amount: "0",
  exactAmount: exact(numerator, "10"),
  currencyCode: "XOF",
  label: "Tontine",
  reference: null,
  createdAt: "2026-10-17T00:00:00Z",
  transaction: {
    id,
    type: "TONTINE_PAYOUT",
    description: "Versement",
    effectiveAt: "2026-10-17T00:00:00Z",
    postedAt: null,
    businessReference: null,
  },
});
void test("accounting display preserves fractions, negatives and large values without changing rail amounts", () => {
  assert.equal(formatWalletAmount("0", "XOF", exact("1", "2")), "0,5 XOF");
  assert.equal(formatWalletAmount("-1", "XOF", exact("-1", "2")), "−0,5 XOF");
  assert.equal(formatWalletAmount("50", "EUR", exact("101", "2")), "0,505 EUR");
  assert.equal(
    formatWalletAmount("9007199254740993", "XOF", exact("18014398509481987", "2")),
    "9 007 199 254 740 993,5 XOF",
  );
  assert.equal(formatWalletAmount("0", "XOF", exact("0")), "0 XOF");
  assert.equal(formatWalletAmount("50", "EUR"), "0,50 EUR");
  assert.equal(assertExactProjection("-1", exact("-1", "2")), -5000n);
  assert.throws(() => assertExactProjection("0", exact("-1", "2")));
  for (const value of [
    exact("1", "3"),
    exact("2", "4"),
    exact("0", "2"),
    exact("01"),
    { ...exact("1"), unit: "MAJOR_UNIT" },
    { ...exact("1"), version: 2 },
  ])
    assert.throws(() => exactMinorAtoms(value));
});
void test("history validates exact movement and historical balances and sorts fractions rather than whole projections", () => {
  const rows = [entry("small", "1"), entry("large", "9")];
  validateHistoryPrecision(rows);
  assert.deepEqual(
    filterWalletHistory(rows, {
      direction: "ALL",
      operationType: "ALL",
      periodDays: null,
      query: "",
      sort: "AMOUNT_DESC",
    }).map((row) => row.id),
    ["large", "small"],
  );
  const movement = {
    ...entry("movement", "5"),
    exactAmount: exact("1", "2"),
    accountingBalanceBefore: "0",
    accountingBalanceAfter: "1",
    exactAccountingBalanceBefore: exact("1", "2"),
    exactAccountingBalanceAfter: exact("1"),
  };
  assert.doesNotThrow(() => {
    validateHistoryPrecision([movement]);
  });
  assert.throws(() => {
    validateHistoryPrecision([{ ...movement, exactAccountingBalanceAfter: exact("3", "2") }]);
  });
  assert.throws(() => {
    const missing: WalletHistoryEntry = { ...movement };
    delete missing.exactAccountingBalanceBefore;
    validateHistoryPrecision([missing]);
  });
  assert.throws(() => {
    const missing: WalletHistoryEntry = { ...movement, fractionalAtoms: 5000 };
    delete missing.exactAmount;
    validateHistoryPrecision([missing]);
  });
  assert.throws(() => {
    validateHistoryPrecision([{ ...movement, fractionalAtoms: 4999 }]);
  });
});
void test("wallet snapshot keeps available units unchanged and refuses an inconsistent accounting projection", async () => {
  const balance = {
    walletId: "wallet",
    currencyCode: "XOF",
    accountingBalance: "0",
    availableBalance: "0",
    reservedBalance: "0",
    exactAccountingBalance: exact("1", "2"),
  };
  const session = {
    apiBaseUrl: "https://api.mansa.test",
    accessToken: "test",
    payerWalletId: "wallet",
  };
  const fetcher: typeof fetch = (url) =>
    Promise.resolve(
      new Response(
        JSON.stringify(
          (typeof url === "string" ? url : url instanceof URL ? url.toString() : url.url).endsWith(
            "/balance",
          )
            ? balance
            : [],
        ),
        {
          status: 200,
        },
      ),
    );
  const snapshot = await getWalletSnapshot(session, fetcher);
  assert.equal(snapshot.balance.availableBalance, "0");
  assert.equal(snapshot.balance.exactAccountingBalance?.numerator, "1");
  balance.accountingBalance = "1";
  await assert.rejects(getWalletSnapshot(session, fetcher), /Projection/);
});
