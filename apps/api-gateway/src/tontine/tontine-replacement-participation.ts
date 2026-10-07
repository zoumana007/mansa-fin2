import { createHash } from "node:crypto";

interface Holding {
  share: {
    publicReference: string;
    payoutMode: string;
    holders: { memberId: string; allocationBps: number; acceptedAt: Date | null }[];
  };
}

/** Fingerprint the full shared allocation, not just the exiting member's percentage. */
export function replacementParticipationHash(holdings: Holding[]): string | null {
  const references = new Set<string>();
  const shares = [];
  for (const { share } of holdings) {
    if (
      !share.publicReference ||
      references.has(share.publicReference) ||
      !["INDIVIDUAL", "SHARED"].includes(share.payoutMode) ||
      share.holders.length === 0
    )
      return null;
    references.add(share.publicReference);
    const members = new Set<string>();
    let total = 0;
    for (const holder of share.holders) {
      if (
        !holder.memberId ||
        members.has(holder.memberId) ||
        !Number.isInteger(holder.allocationBps) ||
        holder.allocationBps <= 0 ||
        holder.allocationBps > 10000 ||
        holder.acceptedAt === null ||
        Number.isNaN(holder.acceptedAt.getTime())
      )
        return null;
      members.add(holder.memberId);
      total += holder.allocationBps;
    }
    if (
      total !== 10000 ||
      (share.payoutMode === "INDIVIDUAL" && share.holders.length !== 1) ||
      (share.payoutMode === "SHARED" && share.holders.length < 2)
    )
      return null;
    shares.push({
      publicReference: share.publicReference,
      payoutMode: share.payoutMode,
      holders: share.holders
        .map((holder) => ({
          memberId: holder.memberId,
          allocationBps: holder.allocationBps,
          acceptedAt: holder.acceptedAt?.toISOString(),
        }))
        .sort((a, b) => (a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : 0)),
    });
  }
  shares.sort((a, b) =>
    a.publicReference < b.publicReference ? -1 : a.publicReference > b.publicReference ? 1 : 0,
  );
  return createHash("sha256").update(JSON.stringify(shares)).digest("hex");
}
