import assert from "node:assert/strict";
import test from "node:test";
import {
  expenseActivityStatusLabel,
  expenseNotificationReference,
  listExpenseActivity,
} from "../src/api/expense-activity";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "fixture",
  payerWalletId: "wallet",
};
const shareReference = `exp_${"a".repeat(32)}`;
const row = {
  id: "11111111-1111-4111-8111-111111111111",
  shareReference,
  perspective: "RECEIVED",
  amount: "500",
  currencyCode: "XOF",
  status: "PENDING",
  updatedAt: "2099-01-01T10:00:00Z",
  expiresAt: "2099-01-02T10:00:00Z",
  requestReference: `cpr_${"b".repeat(32)}`,
};
const reply = (value: unknown) => () => Promise.resolve(Response.json([value]));

void test("activity offers only an active own request and preserves the exact notification scope", async () => {
  assert.deepEqual(
    await listExpenseActivity(session, shareReference, (url, init) => {
      assert.equal(
        url,
        `https://api.mansa.test/v1/transfers/expense-shares/me/activity?reference=${shareReference}`,
      );
      assert.equal(init?.cache, "no-store");
      return Promise.resolve(Response.json([row]));
    }),
    [row],
  );
  for (const change of [
    { status: "PAID" },
    { status: "DECLINED" },
    { status: "CANCELLED" },
    { status: "EXPIRED" },
    { expiresAt: "2020-01-01T00:00:00Z" },
    { perspective: "SENT" },
  ])
    assert.equal(
      (await listExpenseActivity(session, null, reply({ ...row, ...change })))[0]?.requestReference,
      undefined,
    );
  await assert.rejects(
    listExpenseActivity(
      session,
      shareReference,
      reply({ ...row, shareReference: `exp_${"c".repeat(32)}` }),
    ),
    /invalide/u,
  );
  assert.equal(expenseActivityStatusLabel("DECLINED"), "Refusée");
  assert.equal(expenseActivityStatusLabel("EXPIRED"), "Expirée");
});

void test("only real share notifications can deep-link into expense activity", () => {
  assert.equal(
    expenseNotificationReference({
      type: "client.expense_share.received",
      businessReference: shareReference,
    }),
    shareReference,
  );
  assert.equal(
    expenseNotificationReference({
      type: "client.expense_share.paid",
      businessReference: shareReference,
    }),
    shareReference,
  );
  assert.equal(
    expenseNotificationReference({
      type: "client.payment_request.received",
      businessReference: shareReference,
    }),
    null,
  );
  assert.equal(
    expenseNotificationReference({
      type: "client.expense_share.received",
      businessReference: "https://example.test",
    }),
    null,
  );
});
