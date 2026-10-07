interface BeneficiaryMember {
  id: string;
  userId: string;
  status: string;
  user: { kycProfile: { status: string; expiresAt: Date | null } | null };
}

interface BeneficiaryRound {
  beneficiaryMember: BeneficiaryMember | null;
  beneficiaryAllocationSnapshot: unknown;
  beneficiaryParticipationShare: {
    status: string;
    holders: { allocationBps: number; acceptedAt: Date | null; member: BeneficiaryMember }[];
  } | null;
}

/** Revalidate all recipients without changing the frozen round allocation. */
export function assessTontineBeneficiaries(round: BeneficiaryRound, now: Date) {
  const share = round.beneficiaryParticipationShare;
  let members: BeneficiaryMember[] = [];
  let allocationValid = false;
  if (share === null) {
    allocationValid =
      round.beneficiaryMember !== null && round.beneficiaryAllocationSnapshot === null;
    if (round.beneficiaryMember !== null) members = [round.beneficiaryMember];
  } else if (
    round.beneficiaryMember === null &&
    share.status === "ACTIVE" &&
    Array.isArray(round.beneficiaryAllocationSnapshot)
  ) {
    const allocations = round.beneficiaryAllocationSnapshot as unknown[];
    const memberIds = new Set<string>();
    let totalBps = 0;
    allocationValid = allocations.length > 0 && allocations.length === share.holders.length;
    for (const allocation of allocations) {
      if (
        typeof allocation !== "object" ||
        allocation === null ||
        !("memberId" in allocation) ||
        !("allocationBps" in allocation) ||
        typeof allocation.memberId !== "string" ||
        typeof allocation.allocationBps !== "number" ||
        !Number.isInteger(allocation.allocationBps) ||
        allocation.allocationBps <= 0 ||
        allocation.allocationBps > 10_000 ||
        memberIds.has(allocation.memberId)
      ) {
        allocationValid = false;
        break;
      }
      memberIds.add(allocation.memberId);
      totalBps += allocation.allocationBps;
      const holder = share.holders.find((candidate) => candidate.member.id === allocation.memberId);
      if (holder?.allocationBps !== allocation.allocationBps || holder.acceptedAt === null) {
        allocationValid = false;
        break;
      }
      members.push(holder.member);
    }
    allocationValid =
      allocationValid &&
      totalBps === 10_000 &&
      new Set(members.map((member) => member.userId)).size === members.length;
  }
  const kycEligible =
    allocationValid &&
    members.length > 0 &&
    members.every((member) => {
      const kyc = member.user.kycProfile;
      return (
        member.status === "ACTIVE" &&
        kyc?.status === "APPROVED" &&
        (kyc.expiresAt === null || kyc.expiresAt > now)
      );
    });
  return {
    allocationValid,
    kycEligible,
    recipientUserIds: allocationValid ? members.map((member) => member.userId) : [],
  };
}
