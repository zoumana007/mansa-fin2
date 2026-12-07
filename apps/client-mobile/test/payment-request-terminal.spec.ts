import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  getPrivateClientPaymentRequest,
  readTerminalPaymentRequest,
  reconcileRequestAcceptance,
} from "../src/api/transfers";
import { paymentRequestNotificationReference } from "../src/api/notifications";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "fixture",
  payerWalletId: "wallet",
};
const reference = `cpr_${"a".repeat(32)}`;

void test("request notifications open only the private exact request and never submit a payment", async () => {
  assert.equal(
    paymentRequestNotificationReference({
      type: "client.payment_request.declined",
      businessReference: reference,
    }),
    reference,
  );
  assert.equal(
    paymentRequestNotificationReference({
      type: "client.expense_share.received",
      businessReference: reference,
    }),
    null,
  );
  assert.equal(
    paymentRequestNotificationReference({
      type: "client.payment_request.received",
      businessReference: "https://example.test",
    }),
    null,
  );
  const row = { publicReference: reference, status: "EXPIRED" };
  assert.deepEqual(
    await getPrivateClientPaymentRequest(session, reference, (url, init) => {
      assert.equal(
        url,
        `https://api.mansa.test/v1/transfers/payment-requests/me?reference=${reference}`,
      );
      assert.equal(init?.cache, "no-store");
      assert.equal(init.body, undefined);
      return Promise.resolve(Response.json([row]));
    }),
    [row],
  );
  await assert.rejects(
    getPrivateClientPaymentRequest(session, reference, () =>
      Promise.resolve(Response.json([{ ...row, publicReference: `cpr_${"b".repeat(32)}` }])),
    ),
  );
});
const respond =
  (terminal: unknown): typeof fetch =>
  () =>
    Promise.resolve(Response.json({ terminal }));

void test("terminal proof is private read-only and matches the exact request", async () => {
  const terminal = { publicReference: reference, status: "EXPIRED" };
  assert.deepEqual(
    await readTerminalPaymentRequest(session, reference, (url, init) => {
      assert.equal(
        url,
        `https://api.mansa.test/v1/transfers/payment-requests/${reference}/terminal`,
      );
      assert.equal(init?.cache, "no-store");
      assert.equal(init.body, undefined);
      return Promise.resolve(Response.json({ terminal }));
    }),
    terminal,
  );
  assert.equal(await readTerminalPaymentRequest(session, reference, respond(null)), null);
  for (const value of [
    { ...terminal, status: "ACTIVE" },
    { ...terminal, status: "ACCEPTED" },
    { ...terminal, publicReference: `cpr_${"b".repeat(32)}` },
  ])
    await assert.rejects(
      readTerminalPaymentRequest(session, reference, respond(value)),
      /confirmée/u,
    );
});

void test("the resume flow reads the acceptance and terminal proof before it can replay a payment", () => {
  const source = readFileSync(
    new URL("../src/services/payment-request-acceptance.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /if \(previous !== null\) \{\s+const known = await recover\(\);\s+if \(known !== null\) return known;/u,
  );
  assert.match(
    source,
    /if \(result === null\) return null;\s+return \{ outcome: "terminal" as const, result, closed: await clearJournal\(\) \}/u,
  );
});

void test("acceptance reconciliation keeps the original command in the body and rejects other results", async () => {
  const command = {
    payerWalletId: "wallet",
    idempotencyKey: "original-key",
    pricingRuleId: "original-price",
    amount: "500",
    expectedTotalDebit: "510",
  };
  const accepted = { publicReference: reference, status: "ACCEPTED" };
  assert.deepEqual(
    await reconcileRequestAcceptance(session, reference, command, (url, init) => {
      assert.equal(
        url,
        `https://api.mansa.test/v1/transfers/payment-requests/${reference}/accept/reconcile`,
      );
      assert.equal(init?.cache, "no-store");
      const body = init.body;
      if (typeof body !== "string") assert.fail("Expected a JSON request body");
      assert.deepEqual(JSON.parse(body), command);
      return Promise.resolve(Response.json({ accepted }));
    }),
    accepted,
  );
  for (const value of [
    null,
    { ...accepted, status: "ACTIVE" },
    { ...accepted, publicReference: `cpr_${"b".repeat(32)}` },
  ])
    assert.equal(
      await reconcileRequestAcceptance(session, reference, command, () =>
        Promise.resolve(Response.json({ accepted: value })),
      ),
      null,
    );
});
