import type { ClientSubscription } from "../api/client-subscriptions";
import { subscriptionBillingDays } from "./subscription-dates";

export function forecastNextSubscriptionMonth(items: ClientSubscription[], today: Date) {
  const start = Date.UTC(today.getFullYear(), today.getMonth() + 1, 1);
  const end = Date.UTC(today.getFullYear(), today.getMonth() + 2, 1);
  const totals = new Map<string, { amount: bigint; occurrences: number }>();
  let missingDates = 0;
  for (const item of items) {
    if (item.status !== "ACTIVE") continue;
    const anchor = Date.parse(item.nextBillingAt?.slice(0, 10) ?? "");
    if (!Number.isFinite(anchor)) {
      missingDates++;
      continue;
    }
    const occurrences = subscriptionBillingDays(item, start, end).length;
    if (occurrences === 0) continue;
    const total = totals.get(item.currencyCode) ?? { amount: 0n, occurrences: 0 };
    total.amount += BigInt(item.amount) * BigInt(occurrences);
    total.occurrences += occurrences;
    totals.set(item.currencyCode, total);
  }
  return {
    start,
    missingDates,
    totals: [...totals.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([currencyCode, total]) => ({
        currencyCode,
        amount: total.amount.toString(),
        occurrences: total.occurrences,
      })),
  };
}
