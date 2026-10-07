interface Contribution {
  id: string;
  status: string;
  dueAt: Date;
  round: { opensAt: Date };
  ledgerTransactionId: string | null;
  confirmedAt: Date | null;
  idempotencyKey: string | null;
  sourceWalletId: string | null;
  paymentIntentReference: string | null;
  pricingSnapshot: unknown;
}
interface Round {
  id: string;
  opensAt: Date;
  payoutStatus: string;
  confirmedGrossAmount: bigint;
  beneficiaryMemberId: string | null;
  beneficiaryParticipationShareId: string | null;
  beneficiaryAllocationSnapshot: unknown;
  contributions: {
    status: string;
    ledgerTransactionId: string | null;
    idempotencyKey: string | null;
  }[];
}

/** Approved policy: only unopened, financially untouched positions can move. */
export function planReplacementTransfer(input: {
  exitingMemberId: string;
  candidateMemberId: string;
  receivedTurnAt: Date | null;
  exitingRole: string;
  ledgerVerified: boolean;
  contributions: Contribution[];
  rounds: Round[];
  now: Date;
}) {
  const reasons: string[] = [];
  let manualReviewRequired = input.receivedTurnAt !== null || input.exitingRole === "CREATOR";
  if (input.receivedTurnAt !== null) reasons.push("BENEFIT_ALREADY_RECEIVED");
  if (input.exitingRole === "CREATOR") reasons.push("CREATOR_SUCCESSION_REQUIRES_REVIEW");
  if (!input.ledgerVerified) reasons.push("CONFIRMED_CONTRIBUTION_LEDGER_INVALID");
  const contributionIds: string[] = [];
  for (const contribution of input.contributions) {
    if (
      ["REFUND_PENDING", "REFUNDED", "REVERSED", "CHARGEBACK", "UNDER_REVIEW"].includes(
        contribution.status,
      )
    ) {
      manualReviewRequired = true;
      reasons.push("REFUND_OR_FINANCIAL_REVIEW_REQUIRED");
      continue;
    }
    if (contribution.round.opensAt <= input.now || contribution.dueAt <= input.now) {
      if (contribution.status !== "CONFIRMED") reasons.push("PAST_OR_OPEN_OBLIGATION_UNSETTLED");
      continue;
    }
    if (
      contribution.status !== "EXPECTED" ||
      contribution.ledgerTransactionId !== null ||
      contribution.confirmedAt !== null ||
      contribution.idempotencyKey !== null ||
      contribution.sourceWalletId !== null ||
      contribution.paymentIntentReference !== null ||
      contribution.pricingSnapshot !== null
    ) {
      manualReviewRequired = true;
      reasons.push("FUTURE_OBLIGATION_ALREADY_STARTED");
      continue;
    }
    contributionIds.push(contribution.id);
  }
  const rounds: {
    id: string;
    beneficiaryMemberId: string | null;
    beneficiaryAllocationSnapshot: { memberId: string; allocationBps: number }[] | null;
  }[] = [];
  for (const round of input.rounds) {
    if (
      round.opensAt <= input.now ||
      round.payoutStatus !== "NOT_READY" ||
      round.confirmedGrossAmount !== 0n ||
      round.contributions.some(
        (item) =>
          item.status !== "EXPECTED" ||
          item.ledgerTransactionId !== null ||
          item.idempotencyKey !== null,
      )
    ) {
      manualReviewRequired = true;
      reasons.push("BENEFICIARY_TURN_ALREADY_STARTED");
      continue;
    }
    if (round.beneficiaryParticipationShareId === null) {
      if (
        round.beneficiaryMemberId !== input.exitingMemberId ||
        round.beneficiaryAllocationSnapshot !== null
      ) {
        reasons.push("BENEFICIARY_ALLOCATION_INVALID");
        continue;
      }
      rounds.push({
        id: round.id,
        beneficiaryMemberId: input.candidateMemberId,
        beneficiaryAllocationSnapshot: null,
      });
      continue;
    }
    const allocations = round.beneficiaryAllocationSnapshot;
    if (round.beneficiaryMemberId !== null || !Array.isArray(allocations)) {
      reasons.push("BENEFICIARY_ALLOCATION_INVALID");
      continue;
    }
    const members = new Set<string>();
    const transformed: { memberId: string; allocationBps: number }[] = [];
    let total = 0;
    for (const allocation of allocations as unknown[]) {
      if (
        typeof allocation !== "object" ||
        allocation === null ||
        !("memberId" in allocation) ||
        !("allocationBps" in allocation) ||
        typeof allocation.memberId !== "string" ||
        typeof allocation.allocationBps !== "number" ||
        !Number.isInteger(allocation.allocationBps) ||
        allocation.allocationBps <= 0 ||
        allocation.allocationBps > 10000 ||
        members.has(allocation.memberId) ||
        allocation.memberId === input.candidateMemberId
      ) {
        reasons.push("BENEFICIARY_ALLOCATION_INVALID");
        break;
      }
      members.add(allocation.memberId);
      total += allocation.allocationBps;
      transformed.push({
        memberId:
          allocation.memberId === input.exitingMemberId
            ? input.candidateMemberId
            : allocation.memberId,
        allocationBps: allocation.allocationBps,
      });
    }
    if (
      total !== 10000 ||
      !members.has(input.exitingMemberId) ||
      transformed.length !== allocations.length
    ) {
      reasons.push("BENEFICIARY_ALLOCATION_INVALID");
      continue;
    }
    rounds.push({
      id: round.id,
      beneficiaryMemberId: null,
      beneficiaryAllocationSnapshot: transformed,
    });
  }
  if (contributionIds.length === 0 || rounds.length === 0)
    reasons.push("NO_UNTOUCHED_FUTURE_POSITION");
  return {
    executable: reasons.length === 0,
    manualReviewRequired,
    reasons: [...new Set(reasons)],
    contributionIds,
    rounds,
  };
}
