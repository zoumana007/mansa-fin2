export type UsageAggregation = "SUM" | "MAXIMUM" | "AVERAGE" | "LAST_VALUE" | "UNIQUE_EVENT_COUNT";
export interface UsageEventValue {
  quantity: bigint;
  occurredAt: Date;
  sourceReference: string;
}
export interface UsageTier {
  upTo: bigint | null;
  unitAmount: bigint;
}

export function aggregateSubscriptionUsage(mode: UsageAggregation, events: UsageEventValue[]) {
  if (events.some((event) => event.quantity < 0n))
    throw new Error("Usage quantity cannot be negative");
  if (events.length === 0) return 0n;
  if (mode === "SUM") return events.reduce((total, event) => total + event.quantity, 0n);
  if (mode === "MAXIMUM")
    return events.reduce(
      (maximum, event) => (event.quantity > maximum ? event.quantity : maximum),
      0n,
    );
  if (mode === "AVERAGE")
    return events.reduce((total, event) => total + event.quantity, 0n) / BigInt(events.length);
  if (mode === "UNIQUE_EVENT_COUNT") return BigInt(events.length);
  return (
    [...events]
      .sort(
        (left, right) =>
          left.occurredAt.getTime() - right.occurredAt.getTime() ||
          left.sourceReference.localeCompare(right.sourceReference),
      )
      .at(-1)?.quantity ?? 0n
  );
}

export function calculateTieredUsageCharge(input: {
  quantity: bigint;
  includedUnits: bigint;
  tiers: UsageTier[];
  pricing: "VOLUME" | "GRADUATED";
  minimumBillableAmount?: bigint | null;
  maximumBillableAmount?: bigint | null;
}) {
  if (input.quantity < 0n || input.includedUnits < 0n)
    throw new Error("Usage values cannot be negative");
  if (input.tiers.length === 0) throw new Error("Usage pricing requires at least one tier");
  if (input.tiers.some((tier) => tier.unitAmount < 0n))
    throw new Error("Usage tier price cannot be negative");
  const billableUnits =
    input.quantity > input.includedUnits ? input.quantity - input.includedUnits : 0n;
  const sorted = [...input.tiers].sort((left, right) => {
    if (left.upTo === null) return 1;
    if (right.upTo === null) return -1;
    return left.upTo < right.upTo ? -1 : left.upTo > right.upTo ? 1 : 0;
  });
  if (sorted.at(-1)?.upTo !== null) throw new Error("Usage tiers require an open-ended final tier");
  let rawAmount = 0n;
  if (input.pricing === "VOLUME") {
    const tier = sorted.find(({ upTo }) => upTo === null || billableUnits <= upTo);
    if (tier === undefined) throw new Error("Usage tiers require an open-ended final tier");
    rawAmount = billableUnits * tier.unitAmount;
  } else {
    let remaining = billableUnits;
    let previousCap = 0n;
    for (const tier of sorted) {
      const capacity = tier.upTo === null ? remaining : tier.upTo - previousCap;
      const units = remaining < capacity ? remaining : capacity;
      rawAmount += units * tier.unitAmount;
      remaining -= units;
      if (tier.upTo !== null) previousCap = tier.upTo;
      if (remaining === 0n) break;
    }
  }
  const withMinimum =
    input.minimumBillableAmount !== undefined &&
    input.minimumBillableAmount !== null &&
    rawAmount < input.minimumBillableAmount
      ? input.minimumBillableAmount
      : rawAmount;
  const amount =
    input.maximumBillableAmount !== undefined &&
    input.maximumBillableAmount !== null &&
    withMinimum > input.maximumBillableAmount
      ? input.maximumBillableAmount
      : withMinimum;
  return { billableUnits, amount };
}
