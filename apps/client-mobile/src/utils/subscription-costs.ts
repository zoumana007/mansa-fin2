import type { ClientSubscription, ClientSubscriptionBudget } from "../api/client-subscriptions";

function gcd(left: bigint, right: bigint): bigint {
  while (right !== 0n) [left, right] = [right, left % right];
  return left;
}

function nearestMinorUnit(numerator: bigint, denominator: bigint) {
  return ((2n * numerator + denominator) / (2n * denominator)).toString();
}

/** Normalize on a 365-day year for custom cadences. Round only displayed estimates. */
function annualCostFractions(items: ClientSubscription[]) {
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

  return annualByCurrency;
}

export function estimateSubscriptionCosts(items: ClientSubscription[]) {
  return [...annualCostFractions(items).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currencyCode, { numerator, denominator }]) => ({
      currencyCode,
      monthlyAmount: nearestMinorUnit(numerator, denominator * 12n),
      annualAmount: nearestMinorUnit(numerator, denominator),
    }));
}

export function evaluateSubscriptionBudgets(
  items: ClientSubscription[],
  budgets: ClientSubscriptionBudget[],
) {
  const costs = annualCostFractions(items);
  return budgets.map((budget) => {
    const { numerator, denominator } = costs.get(budget.currencyCode) ?? {
      numerator: 0n,
      denominator: 1n,
    };
    const monthlyDenominator = denominator * 12n;
    const limit = BigInt(budget.monthlyLimit) * monthlyDenominator;
    const status = !budget.enabled
      ? "DISABLED"
      : numerator >= limit
        ? "LIMIT"
        : numerator * 100n >= limit * BigInt(budget.warningPercent)
          ? "WARNING"
          : "WITHIN";
    return {
      budget,
      status,
      monthlyAmount: nearestMinorUnit(numerator, monthlyDenominator),
    };
  });
}

export function subscriptionSearchKey(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

export function estimateSubscriptionCategoryCosts(items: ClientSubscription[]) {
  const groups = new Map<string, { label: string | null; items: ClientSubscription[] }>();
  for (const item of items) {
    const label = item.category ?? null;
    const key = subscriptionSearchKey(label ?? "");
    const group = groups.get(key);
    if (group === undefined) groups.set(key, { label, items: [item] });
    else group.items.push(item);
  }
  const byCurrency = new Map<
    string,
    { category: string | null; monthlyAmount: string; annualAmount: string }[]
  >();
  for (const { label, items: groupedItems } of groups.values()) {
    for (const { currencyCode, monthlyAmount, annualAmount } of estimateSubscriptionCosts(
      groupedItems,
    )) {
      const group = byCurrency.get(currencyCode) ?? [];
      group.push({ category: label, monthlyAmount, annualAmount });
      byCurrency.set(currencyCode, group);
    }
  }
  for (const groups of byCurrency.values()) {
    groups.sort((left, right) => {
      const difference = BigInt(right.annualAmount) - BigInt(left.annualAmount);
      if (difference === 0n) return (left.category ?? "").localeCompare(right.category ?? "");
      return difference > 0n ? 1 : -1;
    });
  }
  return byCurrency;
}
