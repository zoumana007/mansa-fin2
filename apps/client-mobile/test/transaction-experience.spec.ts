import assert from "node:assert/strict";
import test from "node:test";
import {
  canRequestMerchantBlock,
  getGuidedSupportFlow,
  getTransactionHelpReasons,
  mapPaymentTypeToTransactionKind,
} from "../src/utils/transaction-experience";

void test("card help remains contextual and keeps generic fallback last", () => {
  const reasons = getTransactionHelpReasons("CARD");
  const codes = reasons.map((reason) => reason.code);

  assert.ok(codes.includes("CARD_HELP"));
  assert.ok(codes.includes("REFUND_NOT_RECEIVED"));
  assert.ok(codes.includes("BLOCK_MERCHANT"));
  assert.equal(reasons.at(-1)?.code, "OTHER");
});

void test("agent withdrawal exposes cash-specific dispute reasons", () => {
  const codes = getTransactionHelpReasons("CASH_AGENT_OUT").map((reason) => reason.code);

  assert.ok(codes.includes("CASH_NOT_RECEIVED"));
  assert.ok(codes.includes("AGENT_DISPUTE"));
  assert.ok(!codes.includes("BLOCK_MERCHANT"));
});

void test("public-sector references stay scoped to public-sector payments", () => {
  assert.ok(
    getTransactionHelpReasons("PUBLIC_SECTOR")
      .map((reason) => reason.code)
      .includes("PUBLIC_REFERENCE_ISSUE"),
  );
  assert.ok(
    !getTransactionHelpReasons("QR")
      .map((reason) => reason.code)
      .includes("PUBLIC_REFERENCE_ISSUE"),
  );
});

void test("current API payment types map without widening sensitive capabilities", () => {
  assert.equal(mapPaymentTypeToTransactionKind("QR"), "QR");
  assert.equal(mapPaymentTypeToTransactionKind("INTERNAL"), "MANSA_TRANSFER");
  assert.equal(mapPaymentTypeToTransactionKind("cash_agent_out"), "CASH_AGENT_OUT");
});

void test("merchant blocking stays limited to technically valid merchant-backed transactions", () => {
  assert.equal(canRequestMerchantBlock("CARD"), true);
  assert.equal(canRequestMerchantBlock("TPE"), true);
  assert.equal(canRequestMerchantBlock("RECURRING"), true);
  assert.equal(canRequestMerchantBlock("QR"), false);
  assert.equal(canRequestMerchantBlock("MANSA_TRANSFER"), false);
  assert.equal(canRequestMerchantBlock("PUBLIC_SECTOR"), false);
});

void test("destructive or dispute actions require server authorization and remain auditable", () => {
  const block = getTransactionHelpReasons("CARD").find((reason) => reason.code === "BLOCK_MERCHANT");
  const wrongAmount = getTransactionHelpReasons("CARD").find((reason) => reason.code === "WRONG_AMOUNT");
  const info = getTransactionHelpReasons("CARD").find((reason) => reason.code === "AUTHORIZATION_DETAILS");

  assert.ok(block);
  assert.ok(wrongAmount);
  assert.ok(info);

  assert.deepEqual(getGuidedSupportFlow(block), {
    reasonCode: "BLOCK_MERCHANT",
    evidenceKinds: [],
    resolutionAction: "REQUEST_MERCHANT_BLOCK",
    requiresServerAuthorization: true,
    createsAuditableCase: true,
  });
  assert.equal(getGuidedSupportFlow(wrongAmount).requiresServerAuthorization, true);
  assert.equal(getGuidedSupportFlow(wrongAmount).createsAuditableCase, true);
  assert.equal(getGuidedSupportFlow(info).createsAuditableCase, false);
});

void test("evidence requirements are structured for guided upload flows", () => {
  const refund = getTransactionHelpReasons("CARD").find((reason) => reason.code === "REFUND_NOT_RECEIVED");
  const cash = getTransactionHelpReasons("CASH_AGENT_OUT").find((reason) => reason.code === "CASH_NOT_RECEIVED");

  assert.ok(refund?.evidenceKinds?.includes("RECEIPT"));
  assert.ok(refund?.evidenceKinds?.includes("DOCUMENT"));
  assert.ok(cash?.evidenceKinds?.includes("PHOTO"));
});
