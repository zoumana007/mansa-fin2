import assert from "node:assert/strict";
import test from "node:test";
import type { ClientPayment } from "../src/api/payments";
import {
  buildTransactionDetail,
  canOfferMerchantBlocking,
  getHelpReasons,
  inferTransactionKind,
} from "../src/utils/transaction-experience";

function payment(overrides: Partial<ClientPayment> = {}): ClientPayment {
  return {
    id: "pay_1",
    publicReference: "MANSA-123",
    type: "QR",
    status: "COMPLETED",
    amount: "10000",
    feeAmount: "100",
    currencyCode: "XOF",
    description: "Marchand QR",
    completedAt: "2026-08-22T00:02:00.000Z",
    createdAt: "2026-08-22T00:01:00.000Z",
    ...overrides,
  };
}

void test("infers MANSA transaction variants without requiring new payment mutations", () => {
  assert.equal(inferTransactionKind(payment()), "QR");
  assert.equal(
    inferTransactionKind(payment({ type: "INTERNAL", description: "Transfert MANSA à Awa" })),
    "MANSA_TRANSFER",
  );
  assert.equal(
    inferTransactionKind(payment({ description: "Retrait agent cash out" })),
    "CASH_OUT",
  );
  assert.equal(
    inferTransactionKind(payment({ description: "Paiement taxe administration" })),
    "GOVERNMENT",
  );
  assert.equal(
    inferTransactionKind(payment({ description: "Recharge Orange Money" })),
    "MOBILE_MONEY",
  );
});

void test("builds a safe rich detail model from existing self-service data", () => {
  const detail = buildTransactionDetail(payment({ description: "duplicate Marchand QR" }), {
    id: "receipt_1",
    reference: "R-1",
    paymentReference: "MANSA-123",
    paymentType: "QR",
    paymentStatus: "COMPLETED",
    merchant: { reference: "M-1", tradeName: "Boutique Kanu" },
    payerMasked: "***1234",
    amount: "10000",
    feeAmount: "100",
    totalAmount: "10100",
    currencyCode: "XOF",
    countryCode: "ML",
    status: "ISSUED",
    issuedAt: "2026-08-22T00:03:00.000Z",
    verificationPayload: "opaque-proof",
    supportReference: "SUP-1",
  });

  assert.equal(detail.title, "Boutique Kanu");
  assert.equal(detail.merchantReference, "M-1");
  assert.equal(detail.supportReference, "SUP-1");
  assert.equal(detail.lifecycle.length, 2);
  assert.ok(detail.flags.includes("DOUBLON_POSSIBLE"));
});

void test("contextual help exposes structured auditable reasons by rail", () => {
  const qrCodes = getHelpReasons("QR").map((reason) => reason.code);
  assert.ok(qrCodes.includes("QR_WRONG_MERCHANT"));
  assert.ok(qrCodes.includes("UNAUTHORIZED_TRANSACTION"));
  assert.ok(qrCodes.includes("OTHER"));

  const cashCodes = getHelpReasons("CASH_OUT").map((reason) => reason.code);
  assert.ok(cashCodes.includes("CASH_NOT_RECEIVED"));
  assert.ok(cashCodes.includes("AGENT_DISPUTE"));
  assert.equal(
    getHelpReasons("CASH_OUT").some((reason) => reason.canBlockMerchant),
    false,
  );

  const governmentCodes = getHelpReasons("GOVERNMENT").map((reason) => reason.code);
  assert.ok(governmentCodes.includes("WRONG_GOVERNMENT_REFERENCE"));
  assert.ok(governmentCodes.includes("PUBLIC_SERVICE_NOT_DELIVERED"));
});

void test("merchant blocking is offered only on technically plausible merchant rails", () => {
  assert.equal(canOfferMerchantBlocking("CARD"), true);
  assert.equal(canOfferMerchantBlocking("TPE"), true);
  assert.equal(canOfferMerchantBlocking("QR"), true);
  assert.equal(canOfferMerchantBlocking("CASH_OUT"), false);
  assert.equal(canOfferMerchantBlocking("MANSA_TRANSFER"), false);
  assert.equal(canOfferMerchantBlocking("GOVERNMENT"), false);
});
