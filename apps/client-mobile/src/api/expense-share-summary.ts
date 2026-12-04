import type { ExpenseShare } from "./transfers";

export type ExpenseShareFilter = "all" | "open" | "finished";

export function filterExpenseShares(
  shares: readonly ExpenseShare[],
  filter: ExpenseShareFilter,
  search: string,
  sourceId?: string,
) {
  const query = search.trim().replace(/^@/, "").toLowerCase();
  return shares.filter((share) => {
    if (sourceId !== undefined && share.sourceTransactionId === sourceId) return true;
    if (filter === "open" && share.status !== "OPEN") return false;
    if (filter === "finished" && !["CLOSED", "CANCELLED"].includes(share.status)) return false;
    return (
      query.length === 0 ||
      share.publicReference.toLowerCase().includes(query) ||
      share.participants.some((part) => part.participantRef.toLowerCase().includes(query))
    );
  });
}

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
