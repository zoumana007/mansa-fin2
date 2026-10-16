import { ConflictException } from "@nestjs/common";
import { allocateTontineNet } from "./tontine-allocation.js";

/** Applies to new approvals/settlements, never to immutable paid-history reads.
 * No beneficiary may receive another beneficiary's fractional entitlement.
 */
export function requireExactTontineCredits(amounts: {
  net: string;
  allocations: { allocationBps: number; amount: string }[];
}) {
  try {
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
