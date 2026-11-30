import { ConflictException } from "@nestjs/common";

export type SubscriptionProrationMode = "NONE" | "IMMEDIATE" | "NEXT_RENEWAL";

export function calculateSubscriptionProration(input: {
  currentAmount: bigint;
  replacementAmount: bigint;
  periodStart: Date;
  periodEnd: Date;
  effectiveAt: Date;
  mode: SubscriptionProrationMode;
}) {
  if (input.effectiveAt < input.periodStart || input.effectiveAt > input.periodEnd)
    throw new ConflictException("Plan change date is outside the current period");
  if (input.periodEnd <= input.periodStart)
    throw new ConflictException("Subscription period is invalid");
  if (input.mode !== "IMMEDIATE")
    return { chargeAmount: 0n, creditAmount: 0n, effectiveAt: input.periodEnd };
  const wholePeriod = BigInt(input.periodEnd.getTime() - input.periodStart.getTime());
  const remaining = BigInt(input.periodEnd.getTime() - input.effectiveAt.getTime());
  const delta = input.replacementAmount - input.currentAmount;
  const adjustment = ((delta < 0n ? -delta : delta) * remaining) / wholePeriod;
  return delta >= 0n
    ? { chargeAmount: adjustment, creditAmount: 0n, effectiveAt: input.effectiveAt }
    : { chargeAmount: 0n, creditAmount: adjustment, effectiveAt: input.effectiveAt };
}
