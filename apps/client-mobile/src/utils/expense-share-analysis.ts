import type { ExpenseShare } from "../api/transfers";

/** Repeated participant rows never imply a second expense or reimbursement. */
export function summarizeOwnedShare(share: ExpenseShare) {
  let paid = 0n;
  let pending = 0n;
  const seen = new Set<string>();
  for (const part of share.participants) {
    if (seen.has(part.id)) continue;
    seen.add(part.id);
    if (part.status === "PAID") paid += BigInt(part.amount);
    if (part.status === "PENDING" && part.userId !== null && part.paymentRequestPublicReference)
      pending += BigInt(part.amount);
  }
  return { total: share.totalAmount, paid: paid.toString(), pending: pending.toString() };
}
