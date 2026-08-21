import assert from "node:assert/strict";
import test from "node:test";
import {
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
