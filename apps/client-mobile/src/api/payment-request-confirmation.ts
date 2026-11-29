import type { ClientPaymentRequestConfirmation } from "./transfers";

export function parseRequestConfirmation(
  value: unknown,
  currencyCode: string,
): ClientPaymentRequestConfirmation | null {
  if (typeof value !== "object" || value === null) return null;
  const proof = value as Record<string, unknown>;
  if (
    typeof proof.paymentReference !== "string" ||
    !/^pay_[a-f0-9]{32}$/.test(proof.paymentReference) ||
    typeof proof.amount !== "string" ||
    !/^[1-9]\d{0,38}$/.test(proof.amount) ||
    typeof proof.feesAndTaxes !== "string" ||
    !/^\d{1,39}$/.test(proof.feesAndTaxes) ||
    typeof proof.totalDebit !== "string" ||
    !/^[1-9]\d{0,38}$/.test(proof.totalDebit) ||
    proof.currencyCode !== currencyCode ||
    typeof proof.completedAt !== "string" ||
    !Number.isFinite(Date.parse(proof.completedAt)) ||
    BigInt(proof.amount) + BigInt(proof.feesAndTaxes) !== BigInt(proof.totalDebit)
  )
    return null;
  return {
    paymentReference: proof.paymentReference,
    amount: proof.amount,
    feesAndTaxes: proof.feesAndTaxes,
    totalDebit: proof.totalDebit,
    completedAt: proof.completedAt,
    currencyCode,
  };
}
