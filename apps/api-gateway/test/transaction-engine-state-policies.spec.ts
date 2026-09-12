/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PaymentStatus, TransferStatus } from "../src/generated/prisma/enums.js";
import { canTransitionPayment } from "../src/transaction-engine/payment-state-policy.js";
import { canTransitionTransfer } from "../src/transaction-engine/transfer-state-policy.js";

const paymentStatuses = Object.values(PaymentStatus);
const transferStatuses = Object.values(TransferStatus);

const allowedPaymentTransitions = new Set([
  `${PaymentStatus.INITIATED}:${PaymentStatus.PROCESSING}`,
  `${PaymentStatus.PROCESSING}:${PaymentStatus.COMPLETED}`,
  `${PaymentStatus.PROCESSING}:${PaymentStatus.FAILED}`,
  `${PaymentStatus.COMPLETED}:${PaymentStatus.REVERSED}`,
  `${PaymentStatus.UNKNOWN}:${PaymentStatus.COMPLETED}`,
  `${PaymentStatus.UNKNOWN}:${PaymentStatus.FAILED}`,
  `${PaymentStatus.UNKNOWN}:${PaymentStatus.REVERSED}`,
]);

const allowedTransferTransitions = new Set([
  `${TransferStatus.PENDING}:${TransferStatus.PROCESSING}`,
  `${TransferStatus.PENDING}:${TransferStatus.CANCELLED}`,
  `${TransferStatus.UNDER_REVIEW}:${TransferStatus.PENDING_CONFIRMATION}`,
  `${TransferStatus.UNDER_REVIEW}:${TransferStatus.REJECTED}`,
  `${TransferStatus.PENDING_CONFIRMATION}:${TransferStatus.PENDING}`,
  `${TransferStatus.PENDING_CONFIRMATION}:${TransferStatus.CANCELLED}`,
  `${TransferStatus.PROCESSING}:${TransferStatus.COMPLETED}`,
  `${TransferStatus.PROCESSING}:${TransferStatus.FAILED}`,
  `${TransferStatus.COMPLETED}:${TransferStatus.REVERSED}`,
]);

test("payment policy accepts only the explicitly allowed transitions", () => {
  for (const from of paymentStatuses) {
    for (const to of paymentStatuses) {
      assert.equal(
        canTransitionPayment(from, to),
        allowedPaymentTransitions.has(`${from}:${to}`),
        `${from} -> ${to}`,
      );
    }
  }
});

test("transfer policy accepts only the explicitly allowed transitions", () => {
  for (const from of transferStatuses) {
    for (const to of transferStatuses) {
      assert.equal(
        canTransitionTransfer(from, to),
        allowedTransferTransitions.has(`${from}:${to}`),
        `${from} -> ${to}`,
      );
    }
  }
});
