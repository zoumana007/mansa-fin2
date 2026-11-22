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
