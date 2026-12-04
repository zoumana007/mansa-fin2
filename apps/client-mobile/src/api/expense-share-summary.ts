import type { ExpenseShare } from "./transfers";

/** Split the displayed totals without ever rounding or using floating point. */
export function summarizeExpenseShare(share: ExpenseShare) {
  let assigned = 0n;
  let paid = 0n;
  let awaitingPayment = 0n;
  let unsent = 0n;
  let inactive = 0n;
  for (const participant of share.participants) {
    const amount = BigInt(participant.amount);
    assigned += amount;
    if (participant.status === "PAID") paid += amount;
    else if (participant.status === "PENDING" && share.status === "OPEN") {
      if (participant.paymentRequestPublicReference == null) unsent += amount;
      else awaitingPayment += amount;
    } else inactive += amount;
  }
  return {
    paid,
    awaitingPayment,
    unsent,
    inactive,
    creatorAmount: BigInt(share.totalAmount) - assigned,
  };
}
