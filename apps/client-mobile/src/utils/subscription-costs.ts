import type { ClientSubscription } from "../api/client-subscriptions";

function gcd(left: bigint, right: bigint): bigint {
  while (right !== 0n) [left, right] = [right, left % right];
  return left;
}

function nearestMinorUnit(numerator: bigint, denominator: bigint) {
  return ((2n * numerator + denominator) / (2n * denominator)).toString();
}

/** Normalize on a 365-day year for custom cadences. Round only displayed estimates. */
export function estimateSubscriptionCosts(items: ClientSubscription[]) {
  const annualByCurrency = new Map<string, { numerator: bigint; denominator: bigint }>();
  for (const item of items) {
    if (item.status !== "ACTIVE") continue;
    let numerator = BigInt(item.amount);
    let denominator = 1n;
    if (item.frequency === "MONTHLY") numerator *= 12n;
    if (item.frequency === "CUSTOM_DAYS") {
      const days = item.customFrequencyDays;
      if (days === null || !Number.isSafeInteger(days) || days < 1) continue;
      numerator *= 365n;
      denominator = BigInt(days);
    }
    const current = annualByCurrency.get(item.currencyCode);
    if (current !== undefined) {
      numerator = current.numerator * denominator + numerator * current.denominator;
      denominator *= current.denominator;
    }
    const factor = gcd(numerator, denominator);
    annualByCurrency.set(item.currencyCode, {
      numerator: numerator / factor,
      denominator: denominator / factor,
    });
  }

  return [...annualByCurrency.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currencyCode, { numerator, denominator }]) => ({
      currencyCode,
      monthlyAmount: nearestMinorUnit(numerator, denominator * 12n),
      annualAmount: nearestMinorUnit(numerator, denominator),
    }));
}
