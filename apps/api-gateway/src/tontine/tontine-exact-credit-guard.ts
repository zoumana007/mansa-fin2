import { ConflictException } from "@nestjs/common";
import { allocateTontineNet } from "./tontine-allocation.js";
import { decodeExactLedgerMagnitude } from "../ledger/exact-ledger-precision.js";

/** Applies to new approvals/settlements, never to immutable paid-history reads.
 * No beneficiary may receive another beneficiary's fractional entitlement.
 */
export function requireExactTontineCredits(
  amounts: {
    net: string;
    allocations: { allocationBps: number; amount: string; fractionalAtoms?: number }[];
  },
  version: 1 | 2 | 3 = 1,
) {
  try {
    if (version === 3) {
      if (
        !/^[1-9]\d*$/.test(amounts.net) ||
        amounts.allocations.length === 0 ||
        amounts.allocations.length > 10000 ||
        amounts.allocations.some(
          (item) =>
            !Number.isInteger(item.allocationBps) ||
            item.allocationBps < 1 ||
            item.allocationBps > 10000,
        ) ||
        amounts.allocations.reduce((sum, item) => sum + item.allocationBps, 0) !== 10000
      )
        throw new Error("Invalid exact shares");
      for (const item of amounts.allocations) {
        if (item.fractionalAtoms === undefined) throw new Error("Missing exact fraction");
        const exact = decodeExactLedgerMagnitude({
          amount: item.amount,
          fractionalAtoms: item.fractionalAtoms,
        });
        if (
          BigInt(exact.numerator) <= 0n ||
          BigInt(exact.numerator) * 10000n !==
            BigInt(amounts.net) * BigInt(item.allocationBps) * BigInt(exact.denominator)
        )
          throw new Error("Changed exact allocation");
      }
      return;
    }
    if (amounts.allocations.some((item) => (item.fractionalAtoms ?? 0) !== 0))
      throw new Error("Legacy fractional injection");
    const expected = allocateTontineNet(
      BigInt(amounts.net),
      amounts.allocations.map((item) => item.allocationBps),
      false,
    );
    if (amounts.allocations.some((item, index) => item.amount !== expected[index]))
      throw new Error("Changed exact allocation");
  } catch {
    throw new ConflictException(
      "Fractional entitlements require Ledger precision support; no distribution was executed",
    );
  }
}
