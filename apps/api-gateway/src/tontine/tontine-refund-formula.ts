export const TONTINE_REFUND_FORMULA = {
  version: 1,
  code: "ELIGIBLE_REMAINING_PRINCIPAL",
  refundFees: false,
  refundTaxes: false,
  requireUnanimousConsent: true,
  requireFundVerification: true,
} as const;

export interface RefundFormulaEvidence {
  principal: bigint;
  paidPrincipal: bigint;
  pendingPrincipal: bigint;
  originalPaymentVerified: boolean;
  hasReceivedTurn: boolean;
  unresolvedDisputes: number;
  successionOrIncident: boolean;
}

/** A quote, never an authorization to debit committed funds. */
export function calculateAutomaticTontineRefund(evidence: RefundFormulaEvidence) {
  if (
    typeof evidence.principal !== "bigint" ||
    typeof evidence.paidPrincipal !== "bigint" ||
    typeof evidence.pendingPrincipal !== "bigint" ||
    evidence.principal <= 0n ||
    evidence.paidPrincipal < 0n ||
    evidence.pendingPrincipal < 0n ||
    evidence.paidPrincipal + evidence.pendingPrincipal > evidence.principal ||
    !Number.isSafeInteger(evidence.unresolvedDisputes) ||
    evidence.unresolvedDisputes < 0 ||
    typeof evidence.originalPaymentVerified !== "boolean" ||
    typeof evidence.hasReceivedTurn !== "boolean" ||
    typeof evidence.successionOrIncident !== "boolean"
  )
    throw new Error("Invalid automatic refund evidence");
  const manualReasons = [
    ...(!evidence.originalPaymentVerified ? ["ORIGINAL_PAYMENT_UNVERIFIED"] : []),
    ...(evidence.hasReceivedTurn ? ["TURN_ALREADY_RECEIVED"] : []),
    ...(evidence.unresolvedDisputes > 0 ? ["UNRESOLVED_DISPUTE"] : []),
    ...(evidence.successionOrIncident ? ["SUCCESSION_OR_INCIDENT"] : []),
  ];
  const remaining = evidence.principal - evidence.paidPrincipal - evidence.pendingPrincipal;
  return {
    formula: TONTINE_REFUND_FORMULA,
    eligible: manualReasons.length === 0 && remaining > 0n,
    amount: manualReasons.length === 0 ? remaining.toString() : null,
    refundedFees: "0",
    refundedTaxes: "0",
    manualReasons,
    executionAuthorized: false,
  };
}
