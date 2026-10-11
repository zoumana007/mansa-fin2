export interface ProtectedRound {
  roundNumber: number;
  payoutStatus: string;
  confirmedGrossAmount: bigint;
  expectedGrossAmount: bigint;
}
const statuses = new Set([
  "NOT_READY",
  "READY",
  "PENDING_REVIEW",
  "APPROVED",
  "PROCESSING",
  "PARTIALLY_PAID",
  "PAID",
  "FAILED",
  "BLOCKED",
  "REVERSED",
  "CANCELLED",
]);

/** Budget evidence, not a central hold or an authorization to use another round's money. */
export function assessTontineFundProtection(
  accountingBalance: bigint,
  rounds: ProtectedRound[],
  sourceRoundNumber: number,
  principal: bigint,
) {
  if (
    accountingBalance < 0n ||
    principal <= 0n ||
    rounds.length === 0 ||
    rounds.length > 10_000 ||
    new Set(rounds.map((round) => round.roundNumber)).size !== rounds.length ||
    rounds.some(
      (round) =>
        !Number.isSafeInteger(round.roundNumber) ||
        round.roundNumber < 1 ||
        !statuses.has(round.payoutStatus) ||
        round.confirmedGrossAmount < 0n ||
        round.expectedGrossAmount < round.confirmedGrossAmount,
    )
  )
    throw new Error("Invalid Tontine fund protection evidence");
  const source = rounds.find((round) => round.roundNumber === sourceRoundNumber);
  if (!source || source.confirmedGrossAmount < principal)
    throw new Error("Original round funds cannot be reconciled");
  // CANCELLED/BLOCKED/FAILED are not legal or collective release proofs. Partial payments stay conservatively protected.
  const committed = rounds
    .filter((round) => round.payoutStatus !== "PAID")
    .reduce((sum, round) => sum + round.confirmedGrossAmount, 0n);
  return {
    accountingBalance: accountingBalance.toString(),
    committedToRounds: committed.toString(),
    unattributedBalance: (accountingBalance > committed
      ? accountingBalance - committed
      : 0n
    ).toString(),
    fundingShortfall: (committed > accountingBalance
      ? committed - accountingBalance
      : 0n
    ).toString(),
    sourceRoundNumber,
    sourceRoundStatus: source.payoutStatus,
    protectionKind: "DERIVED_ROUND_COMMITMENTS_NOT_CENTRAL_HOLDS" as const,
    releaseAuthorized: false as const,
    authorizedReleasedAmount: null,
    blockers: [
      "FUND_RELEASE_AUTHORIZATION_REQUIRED",
      ...(source.payoutStatus === "PAID" ? ["SOURCE_ROUND_ALREADY_PAID"] : []),
      ...(committed > accountingBalance ? ["COLLECTION_FUNDING_SHORTFALL"] : []),
    ],
  };
}
