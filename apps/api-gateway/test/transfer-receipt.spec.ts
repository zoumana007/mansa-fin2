import assert from "node:assert/strict";
import test from "node:test";
import { NotFoundException } from "@nestjs/common";

import {
  isTransferReceiptVerificationCode,
  serializePublicTransferReceipt,
  serializeTransferReceipt,
} from "../src/transfer/transfer-receipt.js";

const receipt = {
  id: "receipt-id",
  publicReference: "trr_1234567890",
  verificationCode: "A".repeat(43),
  amount: 5_000n,
  feeAmount: 100n,
  taxAmount: 20n,
  totalAmount: 5_120n,
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  status: "ISSUED",
  issuedAt: new Date("2026-09-12T00:00:00.000Z"),
  transfer: {
    publicReference: "trf_1234567890",
    status: "COMPLETED",
    completedAt: new Date("2026-09-12T00:00:00.000Z"),
    message: "Participation",
  },
  sender: { profile: { firstName: "Awa", lastName: "Traore" } },
  recipient: {
    profile: { firstName: "Moussa", lastName: "Diallo", mansaIdentifier: "@moussa" },
  },
};

void test("transfer receipt keeps official amounts and only exposes an opaque verification payload", () => {
  const serialized = serializeTransferReceipt(receipt);

  assert.equal(serialized.amount, "5000");
  assert.equal(serialized.feeAmount, "100");
  assert.equal(serialized.taxAmount, "20");
  assert.equal(serialized.totalAmount, "5120");
  assert.match(serialized.verificationPayload, /^mansa:\/\/transfer-receipts\/verify\//);
  assert.doesNotMatch(serialized.verificationPayload, /trr_1234567890/);
});

void test("public transfer receipt verification is deliberately limited", () => {
  const verified = serializePublicTransferReceipt(receipt);

  assert.equal(verified.verification, "VALID");
  assert.equal(verified.documentType, "TRANSFER_RECEIPT");
  assert.doesNotMatch(JSON.stringify(verified), /5000|@moussa|Participation/);
});

void test("transfer receipt verification codes must be opaque random tokens", () => {
  assert.equal(isTransferReceiptVerificationCode("A".repeat(43)), true);
  assert.equal(isTransferReceiptVerificationCode("trr_1234567890"), false);
  assert.throws(
    () => {
      if (!isTransferReceiptVerificationCode("invalid"))
        throw new NotFoundException("Transfer receipt not found");
    },
    NotFoundException,
  );
});
