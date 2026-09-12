import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCompletedTransferNotification,
  buildTransferCancellationNotification,
  buildTransferReviewNotification,
} from "../src/transfer/transfer-notification.js";

const base = {
  recipientUserId: "00000000-0000-4000-8000-000000000001",
  transferId: "00000000-0000-4000-8000-000000000002",
  transferReference: "trf_test",
  receiptReference: "trr_test",
  amount: 2_500n,
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
};

void test("completed transfer notifications are private, receipt-linked and audience-idempotent", () => {
  const sender = buildCompletedTransferNotification({ ...base, audience: "SENDER" });
  const recipient = buildCompletedTransferNotification({ ...base, audience: "RECIPIENT" });

  assert.equal(sender.sensitivity, "PRIVATE");
  assert.equal(sender.metadata?.receiptReference, "trr_test");
  assert.notEqual(sender.idempotencyKey, recipient.idempotencyKey);
  assert.doesNotMatch(sender.body, /00000000/);
  assert.doesNotMatch(JSON.stringify(sender), /verification/);
});

void test("review notifications disclose the client action but never the compliance reason", () => {
  const approved = buildTransferReviewNotification({ ...base, decision: "APPROVE" });
  const rejected = buildTransferReviewNotification({ ...base, decision: "REJECT" });

  assert.equal(approved.sensitivity, "PRIVATE");
  assert.equal(approved.metadata?.decision, "APPROVE");
  assert.match(approved.body, /nouveau devis/i);
  assert.match(rejected.body, /Aucun montant n’a été débité/);
  assert.doesNotMatch(JSON.stringify(approved), /reason|motif|compliance/i);
  assert.notEqual(approved.idempotencyKey, rejected.idempotencyKey);
});

void test("cancellation notification confirms no debit without exposing review data", () => {
  const notification = buildTransferCancellationNotification(base);

  assert.equal(notification.sensitivity, "PRIVATE");
  assert.match(notification.body, /Aucun montant n’a été débité/);
  assert.doesNotMatch(JSON.stringify(notification), /reason|motif|compliance/i);
});
