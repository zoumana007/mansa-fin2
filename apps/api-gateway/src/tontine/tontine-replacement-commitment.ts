import { createHash } from "node:crypto";

export interface ReplacementCommitment {
  benefits?: {
    roundNumber: number;
    dueAt: Date;
    opensAt: Date;
    expectedGrossAmount: bigint;
    shareReference: string | null;
    allocationBps: number;
  }[];
  shares: {
    publicReference: string;
    shareNumber: number;
    payoutMode: string;
    allocationBps: number;
  }[];
  obligations: {
    publicReference: string;
    roundNumber: number;
    amountBase: bigint;
    amountDue: bigint;
    dueAt: Date;
  }[];
}

/** Hash only the personal projection, scoped to the candidate and decision. No money rounding. */
export function replacementCommitmentHash(
  scope: {
    tontineReference: string;
    decisionReference: string;
    candidateUserId: string;
    termsVersion: string;
    currencyCode: string;
  },
  preview: ReplacementCommitment,
): string {
  const compare = (a: { publicReference: string }, b: { publicReference: string }) =>
    a.publicReference < b.publicReference ? -1 : a.publicReference > b.publicReference ? 1 : 0;
  const snapshot = {
    version: "REPLACEMENT_COMMITMENT_V1",
    tontineReference: scope.tontineReference,
    decisionReference: scope.decisionReference,
    candidateUserId: scope.candidateUserId,
    termsVersion: scope.termsVersion,
    currencyCode: scope.currencyCode,
    benefits: (preview.benefits ?? [])
      .map((item) => ({
        roundNumber: item.roundNumber,
        dueAt: item.dueAt.toISOString(),
        opensAt: item.opensAt.toISOString(),
        expectedGrossAmount: item.expectedGrossAmount.toString(),
        shareReference: item.shareReference,
        allocationBps: item.allocationBps,
      }))
      .sort((a, b) => a.roundNumber - b.roundNumber),
    shares: preview.shares
      .map((share) => ({
        publicReference: share.publicReference,
        shareNumber: share.shareNumber,
        payoutMode: share.payoutMode,
        allocationBps: share.allocationBps,
      }))
      .sort(compare),
    obligations: preview.obligations
      .map((item) => ({
        publicReference: item.publicReference,
        roundNumber: item.roundNumber,
        amountBase: item.amountBase.toString(),
        amountDue: item.amountDue.toString(),
        dueAt: item.dueAt.toISOString(),
      }))
      .sort(compare),
  };
  return createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
}
