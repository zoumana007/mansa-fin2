import { describe, expect, it } from "vitest";
import {
  getTransactionHelpReasons,
  mapPaymentTypeToTransactionKind,
} from "../src/utils/transaction-experience";

describe("transaction experience", () => {
  it("keeps card help contextual and ends with a generic fallback", () => {
    const reasons = getTransactionHelpReasons("CARD");

    expect(reasons.map((reason) => reason.code)).toContain("CARD_HELP");
    expect(reasons.map((reason) => reason.code)).toContain("REFUND_NOT_RECEIVED");
    expect(reasons.map((reason) => reason.code)).toContain("BLOCK_MERCHANT");
    expect(reasons.at(-1)?.code).toBe("OTHER");
  });

  it("uses cash-specific reasons for agent withdrawals", () => {
    const reasons = getTransactionHelpReasons("CASH_AGENT_OUT");

    expect(reasons.map((reason) => reason.code)).toContain("CASH_NOT_RECEIVED");
    expect(reasons.map((reason) => reason.code)).toContain("AGENT_DISPUTE");
    expect(reasons.map((reason) => reason.code)).not.toContain("BLOCK_MERCHANT");
  });

  it("uses public-sector reference help only for public-sector payments", () => {
    expect(getTransactionHelpReasons("PUBLIC_SECTOR").map((reason) => reason.code)).toContain(
      "PUBLIC_REFERENCE_ISSUE",
    );
    expect(getTransactionHelpReasons("QR").map((reason) => reason.code)).not.toContain(
      "PUBLIC_REFERENCE_ISSUE",
    );
  });

  it("maps current API payment types without widening sensitive capabilities", () => {
    expect(mapPaymentTypeToTransactionKind("QR")).toBe("QR");
    expect(mapPaymentTypeToTransactionKind("INTERNAL")).toBe("MANSA_TRANSFER");
    expect(mapPaymentTypeToTransactionKind("cash_agent_out")).toBe("CASH_AGENT_OUT");
  });
});
