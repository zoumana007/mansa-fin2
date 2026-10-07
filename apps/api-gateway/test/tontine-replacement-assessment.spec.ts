import assert from "node:assert/strict";
import test from "node:test";
import { assessReplacementContributions } from "../src/tontine/tontine-replacement-assessment.js";

function fixture() {
  const context = {
    collectionLedgerAccountId: "collection",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
  };
  const contribution = {
    publicReference: "tnc",
    status: "CONFIRMED",
    amountBase: 10000n,
    amountDue: 10200n,
    dueAt: new Date("2020-01-01"),
    confirmedAt: new Date("2020-01-01"),
    ledgerTransactionId: "posting",
    sourceWallet: { ledgerAccountId: "source" },
  };
  const posting = {
    id: "posting",
    status: "POSTED",
    type: "TONTINE_CONTRIBUTION",
    businessReference: "tnc",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
    entries: [
      {
        accountId: "source",
        direction: "DEBIT",
        amount: 10200n,
        status: "POSTED",
        currencyCode: "XOF",
      },
      {
        accountId: "collection",
        direction: "CREDIT",
        amount: 10000n,
        status: "POSTED",
        currencyCode: "XOF",
      },
      {
        accountId: "fees",
        direction: "CREDIT",
        amount: 200n,
        status: "POSTED",
        currencyCode: "XOF",
      },
    ],
  };
  const assess = () =>
    assessReplacementContributions([contribution], [posting], context, new Date("2026-01-01"));
  return { context, contribution, posting, assess };
}
void test("posted source debit and collection credit prove the confirmed contribution", () => {
  const f = fixture();
  const result = f.assess();
  assert.equal(result.contributionsLedgerVerified, true);
  assert.equal(result.allContributionsConfirmed, true);
  assert.equal(result.verifiedContributionCount, 1);
  assert.equal(result.confirmedContributionAmount, "10200");
});
void test("a reference alone or another business, currency, country or environment is not evidence", () => {
  for (const key of [
    "status",
    "type",
    "businessReference",
    "currencyCode",
    "countryCode",
    "environment",
  ] as const) {
    const f = fixture();
    f.posting[key] = "wrong";
    assert.equal(f.assess().contributionsLedgerVerified, false);
  }
  const f = fixture();
  assert.equal(
    assessReplacementContributions([f.contribution], [], f.context, new Date())
      .contributionsLedgerVerified,
    false,
  );
});
void test("unposted, wrong-currency, unbalanced and redirected entries fail closed", () => {
  for (const key of ["status", "currencyCode", "accountId"] as const) {
    const f = fixture();
    const entry = f.posting.entries[0];
    assert.ok(entry);
    entry[key] = "wrong";
    assert.equal(f.assess().contributionsLedgerVerified, false);
  }
  const f = fixture();
  const entry = f.posting.entries[2];
  assert.ok(entry);
  entry.amount = 300n;
  assert.equal(f.assess().contributionsLedgerVerified, false);
});
void test("missing confirmation timestamp and collection account fail closed", () => {
  const f = fixture();
  assert.equal(
    assessReplacementContributions(
      [{ ...f.contribution, confirmedAt: null }],
      [f.posting],
      f.context,
      new Date(),
    ).contributionsLedgerVerified,
    false,
  );
  assert.equal(
    assessReplacementContributions(
      [f.contribution],
      [f.posting],
      { ...f.context, collectionLedgerAccountId: null },
      new Date(),
    ).contributionsLedgerVerified,
    false,
  );
});
void test("duplicate ledger references cannot prove two contributions", () => {
  const f = fixture();
  const result = assessReplacementContributions(
    [f.contribution, { ...f.contribution }],
    [f.posting],
    f.context,
    new Date(),
  );
  assert.equal(result.verifiedContributionCount, 1);
  assert.equal(result.contributionsLedgerVerified, false);
});
void test("past and future obligations remain exact and waived or reversed amounts are not silently forgiven", () => {
  const f = fixture();
  const result = assessReplacementContributions(
    [
      { ...f.contribution, status: "LATE", amountDue: 9007199254740993n },
      { ...f.contribution, status: "EXPECTED", dueAt: new Date("2099-01-01"), amountDue: 5000n },
      { ...f.contribution, status: "WAIVED_BY_POLICY", amountDue: 1000n },
      { ...f.contribution, status: "REVERSED", amountDue: 2000n },
    ],
    [],
    f.context,
    new Date("2026-01-01"),
  );
  assert.equal(result.unresolvedContributionCount, 4);
  assert.equal(result.futureContributionAmount, "5000");
  assert.equal(result.overdueContributionAmount, "9007199254743993");
  assert.equal(result.unresolvedContributionAmount, "9007199254748993");
  assert.equal(result.allContributionsConfirmed, false);
});
void test("empty calendar is not treated as a fully settled member", () => {
  const f = fixture();
  assert.equal(
    assessReplacementContributions([], [], f.context, new Date()).allContributionsConfirmed,
    false,
  );
});
