import type { ClientSubscription } from "../api/client-subscriptions";

const dayMs = 24 * 60 * 60 * 1000;

export type SubscriptionHorizon = 7 | 30 | 90;

export function subscriptionDateInput(value: string): string | null | undefined {
  const day = value.trim();
  if (day === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const date = new Date(day);
  if (!Number.isFinite(date.getTime())) return undefined;
  const iso = date.toISOString();
  return iso.slice(0, 10) === day ? iso : undefined;
}

export function upcomingSubscriptionDates(
  items: ClientSubscription[],
  today: Date,
  horizon: SubscriptionHorizon = 7,
) {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const end = start + horizon * dayMs;
  return items
    .flatMap((item) => {
      if (item.status !== "ACTIVE") return [];
      const dates = [
        { kind: "trial", date: item.trialEndsAt },
        { kind: "billing", date: item.nextBillingAt },
      ] as const;
      return dates.flatMap(({ kind, date }) => {
        if (date === null || date === undefined) return [];
        const day = Date.parse(date.slice(0, 10));
        return day >= start && day <= end
          ? [{ item, day, kind, daysUntil: (day - start) / dayMs }]
          : [];
      });
    })
    .sort((left, right) => left.day - right.day);
}

export function activeSubscriptionReminders(items: ClientSubscription[], today: Date) {
  return upcomingSubscriptionDates(items, today, 30).filter(
    ({ item, daysUntil }) =>
      typeof item.reminderLeadDays === "number" && daysUntil <= item.reminderLeadDays,
  );
}

/** Returns paid billing dates in the half-open interval [start, end). */
export function subscriptionBillingDays(item: ClientSubscription, start: number, end: number) {
  const anchor = Date.parse(item.nextBillingAt?.slice(0, 10) ?? "");
  if (item.status !== "ACTIVE" || !Number.isFinite(anchor)) return [];
  const trialEnd = Date.parse(item.trialEndsAt?.slice(0, 10) ?? "");
  const first = Math.max(start, anchor, Number.isFinite(trialEnd) ? trialEnd : start);
  if (first >= end) return [];
  const dates: number[] = [];
  if (item.frequency === "CUSTOM_DAYS") {
    const days = item.customFrequencyDays;
    if (days === null || !Number.isSafeInteger(days) || days < 1) return [];
    const interval = days * dayMs;
    const firstOccurrence = anchor + Math.ceil((first - anchor) / interval) * interval;
    for (let date = firstOccurrence; date < end; date += interval) dates.push(date);
    return dates;
  }

  const origin = new Date(anchor);
  const offset = item.frequency === "ANNUAL" ? 12 : 1;
  const lower = new Date(first);
  const lowerMonths =
    (lower.getUTCFullYear() - origin.getUTCFullYear()) * 12 +
    lower.getUTCMonth() -
    origin.getUTCMonth();
  for (let months = Math.ceil(lowerMonths / offset) * offset - lowerMonths; ; months += offset) {
    const monthDate = new Date(first);
    monthDate.setUTCFullYear(lower.getUTCFullYear(), lower.getUTCMonth() + months, 1);
    const monthStart = monthDate.getTime();
    if (monthStart >= end) break;
    monthDate.setUTCMonth(monthDate.getUTCMonth() + 1, 0);
    const lastDay = monthDate.getUTCDate();
    const day = monthStart + (Math.min(origin.getUTCDate(), lastDay) - 1) * dayMs;
    if (day >= first && day < end) dates.push(day);
  }
  return dates;
}

export function subscriptionCalendarDates(
  items: ClientSubscription[],
  today: Date,
  horizon: SubscriptionHorizon,
) {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const end = start + (horizon + 1) * dayMs;
  const trials = upcomingSubscriptionDates(items, today, horizon)
    .filter(({ kind }) => kind === "trial")
    .map((entry) => ({ ...entry, estimated: false }));
  const payments = items.flatMap((item) =>
    subscriptionBillingDays(item, start, end).map((day) => ({
      item,
      day,
      kind: "billing" as const,
      estimated: day !== Date.parse(item.nextBillingAt?.slice(0, 10) ?? ""),
    })),
  );
  return [...trials, ...payments].sort((left, right) => left.day - right.day);
}
