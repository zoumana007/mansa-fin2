import assert from "node:assert/strict";
import test from "node:test";
import { getClientBudgetWallet } from "../src/api/budgets";
import { assertSavingsWalletScope, financeMinorAmount } from "../src/api/finance-inputs";
import { getClientSavingsFundingWallet } from "../src/api/savings";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "fixture",
};
const context = {
  id: "wallet",
  publicReference: "wal_source",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "SANDBOX",
  status: "ACTIVE",
};

void test("budget and savings forms convert exact amounts and reject overflow before saving", () => {
  assert.equal(financeMinorAmount("92 233 720 368 547 758,07", "EUR"), "9223372036854775807");
  assert.equal(financeMinorAmount("92 233 720 368 547 758,08", "EUR"), null);
  assert.equal(financeMinorAmount("9007199254740993", "XOF"), "9007199254740993");
  assert.equal(financeMinorAmount("0", "XOF"), null);
  assert.equal(financeMinorAmount("500,25", "XOF"), null);
});

void test("finance forms require the same active account and savings rejects mismatched scope", async () => {
  for (const fetchWallet of [getClientBudgetWallet, getClientSavingsFundingWallet]) {
    const wallet = await fetchWallet(session, (url, init) => {
      assert.equal(url, "https://api.mansa.test/v1/wallets/me/wallet");
      assert.equal(init?.cache, "no-store");
      return Promise.resolve(Response.json(context));
    });
    assert.deepEqual(wallet, context);
    for (const invalid of [
      { ...context, id: "other" },
      { ...context, status: "FROZEN" },
    ])
      await assert.rejects(
        fetchWallet(session, () => Promise.resolve(Response.json(invalid))),
        /compte source actif/u,
      );
    assert.doesNotThrow(() => {
      assertSavingsWalletScope(wallet, context);
    });
    assert.throws(() => {
      assertSavingsWalletScope(wallet, { ...context, environment: "PRODUCTION" });
    }, /environnement/u);
  }
});
