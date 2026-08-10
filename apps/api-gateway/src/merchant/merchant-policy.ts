import type { MerchantStatus } from "../generated/prisma/client.js";

const transitions: Readonly<Record<MerchantStatus, readonly MerchantStatus[]>> = {
  PENDING_APPROVAL: ["ACTIVE", "SUSPENDED", "CLOSED"],
  ACTIVE: ["SUSPENDED", "CLOSED"],
  SUSPENDED: ["ACTIVE", "CLOSED"],
  CLOSED: [],
};

export function canTransitionMerchant(from: MerchantStatus, to: MerchantStatus): boolean {
  return transitions[from].includes(to);
}
