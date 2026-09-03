import assert from "node:assert/strict";
import test from "node:test";
import type { ClientPayment } from "../src/api/payments";
import { buildTransactionSupportDraft } from "../src/utils/transaction-support";
import {
  buildTransactionDetail,
  canOfferMerchantBlocking,
  getGuidedSupportFlow,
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

void test("transaction support preserves the reference and reason without financial data", () => {
  const detail = buildTransactionDetail(payment());
  for (const reason of getHelpReasons(detail.kind)) {
    const draft = buildTransactionSupportDraft(detail, reason);
    assert.equal(draft.correlationId, detail.reference);
    assert.equal(draft.categoryCode, reason.code.toLowerCase());
    assert.match(draft.categoryCode, /^[a-z0-9_.-]{2,100}$/);
    assert.ok(draft.description.includes(reason.code));
    assert.ok(draft.description.includes(detail.reference));
    assert.equal("amount" in draft, false);
    assert.equal("resolutionAction" in draft, false);
    assert.equal("payerMasked" in draft, false);
  }
});

void test("transaction support bounds editable text to the ticket API limits", () => {
  const detail = buildTransactionDetail(payment());
  const reason = getHelpReasons(detail.kind)[0];
  assert.ok(reason !== undefined);
  const draft = buildTransactionSupportDraft(detail, {
    ...reason,
    label: "a".repeat(300),
    description: "b".repeat(3000),
  });
  assert.equal(draft.subject.length, 150);
  assert.equal(draft.description.length, 2000);
});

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
  assert.equal(canOfferMerchantBlocking("QR"), false);
  assert.equal(canOfferMerchantBlocking("CASH_OUT"), false);
  assert.equal(canOfferMerchantBlocking("MANSA_TRANSFER"), false);
  assert.equal(canOfferMerchantBlocking("GOVERNMENT"), false);
});

void test("sensitive support actions require server authorization and remain auditable", () => {
  const block = getHelpReasons("CARD").find((reason) => reason.canBlockMerchant);
  const dispute = getHelpReasons("QR").find((reason) => reason.code === "WRONG_AMOUNT");
  const info = getHelpReasons("UNKNOWN").find((reason) => reason.code === "OTHER");

  assert.ok(block);
  assert.ok(dispute);
  assert.ok(info);
  assert.equal(getGuidedSupportFlow(block).resolutionAction, "REQUEST_MERCHANT_BLOCK");
  assert.equal(getGuidedSupportFlow(block).requiresServerAuthorization, true);
  assert.equal(getGuidedSupportFlow(dispute).requiresServerAuthorization, true);
  assert.equal(getGuidedSupportFlow(dispute).createsAuditableCase, true);
  assert.equal(getGuidedSupportFlow(info).createsAuditableCase, false);
});

void test("guided support exposes structured evidence without mutating payments", () => {
  const refund = getHelpReasons("CARD").find((reason) => reason.code === "REFUND_MISSING");
  const cash = getHelpReasons("CASH_OUT").find((reason) => reason.code === "CASH_NOT_RECEIVED");

  assert.ok(refund);
  assert.ok(cash);
  assert.ok(getGuidedSupportFlow(refund).evidenceKinds.includes("RECEIPT"));
  assert.ok(getGuidedSupportFlow(cash).evidenceKinds.includes("PHOTO"));
});
