import type { ProtectedRound } from "./tontine-fund-protection.js";

interface ReservationPosting {
  id: string;
  status: string;
  type: string;
  businessReference: string | null;
  parentId: string | null;
  countryCode: string;
  environment: string;
  currencyCode: string;
  entries: {
    accountId: string;
    direction: string;
    status: string;
    amount: bigint;
    currencyCode: string;
  }[];
}

export interface RefundCommitmentEvidence {
  instructionId: string;
  refundReference: string;
  roundNumber: number;
  amount: bigint;
  status: string;
  originalTransactionId: string;
  reserveAccountId: string;
  reservation: ReservationPosting;
}

/** Pure projection only. The caller must load approved, consent-bound settlements
 * scoped to the same group. Never rewrites collected historical amounts. */
export function projectTontineRefundCommitments(
  rounds: ProtectedRound[],
  settlements: RefundCommitmentEvidence[],
  context: {
    collectionAccountId: string;
    countryCode: string;
    environment: string;
    currencyCode: string;
    paidReducedRounds?: number[];
  },
): ProtectedRound[] {
  const invalid = () => new Error("Invalid Tontine refund commitment evidence");
  if (
    rounds.length === 0 ||
    rounds.length > 10_000 ||
    settlements.length > 10_000 ||
    new Set(rounds.map((round) => round.roundNumber)).size !== rounds.length ||
    rounds.some(
      (round) =>
        !Number.isSafeInteger(round.roundNumber) ||
        round.roundNumber < 1 ||
        round.confirmedGrossAmount < 0n ||
        round.expectedGrossAmount < round.confirmedGrossAmount,
    ) ||
    Object.values(context).some((value) => !value)
  )
    throw invalid();
  const instructions = new Set<string>();
  const postings = new Set<string>();
  const reserves = new Set<string>();
  const released = new Map<number, bigint>();
  for (const settlement of settlements) {
    const posting = settlement.reservation;
    const round = rounds.find((candidate) => candidate.roundNumber === settlement.roundNumber);
    if (
      !round ||
      (round.payoutStatus === "PAID" &&
        (!context.paidReducedRounds?.includes(round.roundNumber) ||
          settlement.status !== "PAID")) ||
      !settlement.instructionId ||
      !posting.id ||
      !settlement.originalTransactionId ||
      !settlement.reserveAccountId ||
      settlement.amount <= 0n ||
      !["RESERVED", "PAID"].includes(settlement.status) ||
      instructions.has(settlement.instructionId) ||
      postings.has(posting.id) ||
      reserves.has(settlement.reserveAccountId) ||
      settlement.reserveAccountId === context.collectionAccountId ||
      posting.status !== "POSTED" ||
      posting.type !== "TONTINE_REFUND_RESERVE" ||
      posting.businessReference !== settlement.refundReference ||
      posting.parentId !== settlement.originalTransactionId ||
      posting.countryCode !== context.countryCode ||
      posting.environment !== context.environment ||
      posting.currencyCode !== context.currencyCode ||
      posting.entries.length !== 2 ||
      posting.entries.some(
        (entry) =>
          entry.status !== "POSTED" ||
          entry.amount !== settlement.amount ||
          entry.currencyCode !== context.currencyCode,
      ) ||
      posting.entries.filter(
        (entry) => entry.direction === "DEBIT" && entry.accountId === context.collectionAccountId,
      ).length !== 1 ||
      posting.entries.filter(
        (entry) => entry.direction === "CREDIT" && entry.accountId === settlement.reserveAccountId,
      ).length !== 1
    )
      throw invalid();
    instructions.add(settlement.instructionId);
    postings.add(posting.id);
    reserves.add(settlement.reserveAccountId);
    const amount = (released.get(round.roundNumber) ?? 0n) + settlement.amount;
    if (amount > round.confirmedGrossAmount) throw invalid();
    released.set(round.roundNumber, amount);
  }
  return rounds.map((round) => ({
    ...round,
    confirmedGrossAmount: round.confirmedGrossAmount - (released.get(round.roundNumber) ?? 0n),
  }));
}
