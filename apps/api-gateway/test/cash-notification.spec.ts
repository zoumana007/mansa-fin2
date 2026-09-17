import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCashLifecycleNotification,
  buildCashOperationNotification,
} from "../src/agent/cash-notification.js";

void test("cash deposit notifications are private, deterministic and receipt-linked", () => {
  const notification = buildCashOperationNotification({
    operationType: "DEPOSIT",
    operationId: "2f68600d-611f-4b76-a1e6-4390cc98e67a",
    operationReference: "dep_123",
    receiptReference: "rcp_123",
    recipientUserId: "6f2448e2-f45c-4562-b943-d25254871674",
    amount: 10_000n,
    feeAmount: 100n,
    customerAmount: 9_900n,
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
  });

  assert.equal(notification.type, "cash.deposit.completed");
  assert.equal(notification.category, "TRANSACTION");
  assert.equal(notification.sensitivity, "PRIVATE");
  assert.equal(
    notification.idempotencyKey,
    "cash-deposit-notification:2f68600d-611f-4b76-a1e6-4390cc98e67a",
  );
  assert.deepEqual(notification.metadata, {
    operationType: "DEPOSIT",
    receiptReference: "rcp_123",
    amount: "10000",
    feeAmount: "100",
    customerAmount: "9900",
    currencyCode: "XOF",
  });
});

void test("cash withdrawal notifications expose no authorization token", () => {
  const notification = buildCashOperationNotification({
    operationType: "WITHDRAWAL",
    operationId: "2f68600d-611f-4b76-a1e6-4390cc98e67a",
    operationReference: "wdr_123",
    receiptReference: "rcp_456",
    recipientUserId: "6f2448e2-f45c-4562-b943-d25254871674",
    amount: 10_000n,
    feeAmount: 200n,
    customerAmount: 10_200n,
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
  });

  assert.equal(notification.type, "cash.withdrawal.completed");
  assert.equal(notification.businessReference, "wdr_123");
  assert.doesNotMatch(JSON.stringify(notification), /authorizationToken|tokenHash|walletId/);
});

void test("cash lifecycle notifications are private idempotent and contain no reusable secret", () => {
  for (const event of ["AUTHORIZED", "CANCELLED", "EXPIRED", "DISPUTED"] as const) {
    const notification = buildCashLifecycleNotification({
      event,
      referenceId: "event-id",
      businessReference: "cash-reference",
      recipientUserId: "6f2448e2-f45c-4562-b943-d25254871674",
      amount: 10_000n,
      feeAmount: 100n,
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
    });
    assert.equal(notification.sensitivity, "PRIVATE");
    assert.equal(notification.idempotencyKey, `cash-lifecycle-${event.toLowerCase()}:event-id`);
    assert.doesNotMatch(JSON.stringify(notification), /authorizationToken|tokenHash|walletId|PIN/);
  }
});
