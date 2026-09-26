import { ConflictException } from "@nestjs/common";

export function nextSubscriptionPeriodEnd(
  start: Date,
  interval:
    | "DAY"
    | "WEEK"
    | "MONTH"
    | "QUARTER"
    | "SEMESTER"
    | "YEAR"
    | "CUSTOM_DAYS"
    | "CUSTOM_CALENDAR",
  count: number,
) {
  if (count < 1) throw new ConflictException("Subscription interval is invalid");
  const end = new Date(start);
  const addMonthsWithoutDrift = (months: number) => {
    const day = end.getUTCDate();
    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + months);
    const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(day, lastDay));
  };
  if (interval === "DAY" || interval === "CUSTOM_DAYS") end.setUTCDate(end.getUTCDate() + count);
  else if (interval === "WEEK") end.setUTCDate(end.getUTCDate() + 7 * count);
  else if (interval === "MONTH") addMonthsWithoutDrift(count);
  else if (interval === "QUARTER") addMonthsWithoutDrift(3 * count);
  else if (interval === "SEMESTER") addMonthsWithoutDrift(6 * count);
  else if (interval === "YEAR") addMonthsWithoutDrift(12 * count);
  else throw new ConflictException("A custom calendar requires a published billing schedule");
  return end;
}
