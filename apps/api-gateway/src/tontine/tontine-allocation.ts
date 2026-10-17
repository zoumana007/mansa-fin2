/** The array order is immutable financial evidence and breaks equal-remainder ties. */
export function allocateTontineNet(net: bigint, shares: number[], rounded: boolean): string[] {
  if (
    net <= 0n ||
    shares.length === 0 ||
    shares.length > 10_000 ||
    shares.some((bps) => !Number.isInteger(bps) || bps <= 0 || bps > 10_000) ||
    shares.reduce((sum, bps) => sum + bps, 0) !== 10_000
  )
    throw new Error("Invalid payout allocation");
  const rows = shares.map((bps, index) => ({
    index,
    amount: (net * BigInt(bps)) / 10_000n,
    remainder: (net * BigInt(bps)) % 10_000n,
  }));
  if (!rounded && rows.some((row) => row.remainder !== 0n))
    throw new Error("Payout allocation cannot be represented exactly");
  let remaining = net - rows.reduce((sum, row) => sum + row.amount, 0n);
  const ranked = [...rows].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  );
  for (const row of ranked) {
    if (remaining === 0n) break;
    row.amount += 1n;
    remaining -= 1n;
  }
  // A zero recipient credit is not a valid Ledger payout; never redirect that share.
  if (remaining !== 0n || rows.some((row) => row.amount <= 0n))
    throw new Error("Payout amount is insufficient for all beneficiaries");
  return rows.map((row) => row.amount.toString());
}

export function tontineAllocationReceiptProof(
  version: 1 | 2 | 3,
  allocations: { memberId: string; allocationBps: number; fractionalAtoms?: number }[],
  memberId: string,
) {
  if (version === 3) {
    const fraction = allocations.find((item) => item.memberId === memberId)?.fractionalAtoms;
    if (fraction === undefined || !Number.isInteger(fraction) || fraction < 0 || fraction > 9999)
      throw new Error("Invalid receipt fraction");
    return {
      allocationPolicy: "EXACT_FRACTIONAL_V1" as const,
      amountReceivedFractionalAtoms: fraction,
    };
  }
  return version === 1
    ? {}
    : {
        allocationPolicy: "LARGEST_REMAINDER_V1" as const,
        allocationShares: allocations.map((item) => item.allocationBps),
        allocationIndex: allocations.findIndex((item) => item.memberId === memberId),
      };
}
