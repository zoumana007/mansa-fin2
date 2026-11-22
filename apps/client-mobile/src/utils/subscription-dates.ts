import type { ClientSubscription } from "../api/client-subscriptions";

const dayMs = 24 * 60 * 60 * 1000;

export type SubscriptionHorizon = 7 | 30 | 90;

export function upcomingSubscriptionDates(
  items: ClientSubscription[],
  today: Date,
  horizon: SubscriptionHorizon = 7,
) {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const end = start + horizon * dayMs;
  return items
    .flatMap((item) => {
      if (item.status !== "ACTIVE" || item.nextBillingAt === null) return [];
      const day = Date.parse(item.nextBillingAt.slice(0, 10));
      return day >= start && day <= end ? [{ item, day }] : [];
    })
    .sort((left, right) => left.day - right.day);
}
