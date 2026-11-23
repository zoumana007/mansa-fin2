import type { ClientSubscription } from "../api/client-subscriptions";

const dayMs = 86_400_000;

function countOccurrences(item: ClientSubscription, anchor: number, start: number, end: number) {
  if (anchor >= end || start >= end) return 0;
  if (item.frequency === "CUSTOM_DAYS") {
    const days = item.customFrequencyDays;
    if (days === null || !Number.isSafeInteger(days) || days < 1) return 0;
    const firstDay = Math.max(0, Math.ceil((start - anchor) / dayMs));
    const lastDay = Math.ceil((end - anchor) / dayMs) - 1;
    return Math.max(0, Math.floor(lastDay / days) - Math.ceil(firstDay / days) + 1);
  }

  const original = new Date(anchor);
  const target = new Date(end - dayMs);
  const months =
    (target.getUTCFullYear() - original.getUTCFullYear()) * 12 +
    target.getUTCMonth() -
    original.getUTCMonth();
  if (months < 0 || (item.frequency === "ANNUAL" && months % 12 !== 0)) return 0;
  const day = Math.min(original.getUTCDate(), target.getUTCDate());
  const expected = end - (target.getUTCDate() - day + 1) * dayMs;
  return expected >= start && expected >= anchor ? 1 : 0;
}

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
    const trialEnd = Date.parse(item.trialEndsAt?.slice(0, 10) ?? "");
    const firstPaidDay = Number.isFinite(trialEnd) ? Math.max(start, trialEnd) : start;
    const occurrences = countOccurrences(item, anchor, firstPaidDay, end);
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
