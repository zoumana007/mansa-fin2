import type { ExpenseShare } from "./transfers";

export type ExpenseShareFilter = "all" | "open" | "finished";

export function expenseCollectionStatus(share: ExpenseShare) {
  const { participants } = share;
  if (share.status === "CANCELLED") return "CANCELLED";
  if (participants.length === 0 || !["OPEN", "CLOSED"].includes(share.status)) return "UNKNOWN";
  if (participants.every((part) => part.status === "PAID")) return "PAID";
  if (participants.some((part) => part.status === "PAID")) return "PARTIALLY_PAID";
  if (participants.every((part) => part.status === "EXPIRED")) return "EXPIRED";
  if (share.status === "CLOSED") return "CLOSED_UNPAID";
  if (
    participants.some(
      (part) =>
        part.status === "PENDING" &&
        part.userId !== null &&
        part.paymentRequestPublicReference != null,
    )
  )
    return "REQUESTED";
  return "NOT_COLLECTED";
}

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
  let guestOutstanding = 0n;
  let inactive = 0n;
  for (const participant of share.participants) {
    const amount = BigInt(participant.amount);
    assigned += amount;
    if (participant.status === "PAID") paid += amount;
    else if (participant.status === "PENDING" && share.status === "OPEN") {
      if (participant.userId === null && participant.paymentRequestPublicReference == null)
        guestOutstanding += amount;
      else if (participant.paymentRequestPublicReference == null) unsent += amount;
      else awaitingPayment += amount;
    } else inactive += amount;
  }
  return {
    paid,
    awaitingPayment,
    unsent,
    guestOutstanding,
    inactive,
    creatorAmount: BigInt(share.totalAmount) - assigned,
  };
}
