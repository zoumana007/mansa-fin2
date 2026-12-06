import type { ScheduledTransfer } from "./transfers";

export const scheduledFrequencyLabels: Record<ScheduledTransfer["frequency"], string> = {
  ONCE: "Une fois",
  WEEKLY: "Chaque semaine",
  MONTHLY: "Chaque mois",
  CUSTOM_DAYS: "Personnalisée",
};

export function scheduledCalendarDays(start = new Date()): [Date, ...Date[]] {
  const day = (offset: number) =>
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset, 12);
  return [day(1), ...Array.from({ length: 13 }, (_, index) => day(index + 2))];
}

export function formatScheduledExecution(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(date)
    : "Date à vérifier";
}

export function scheduledUpcomingEntries(items: readonly ScheduledTransfer[], now = Date.now()) {
  return items
    .flatMap((item) => {
      const time = Date.parse(item.nextExecutionAt);
      return item.status === "ACTIVE" && Number.isFinite(time)
        ? [{ item, time, overdue: time <= now }]
        : [];
    })
    .sort(
      (left, right) =>
        left.time - right.time ||
        left.item.publicReference.localeCompare(right.item.publicReference),
    );
}

function localDateTime(date: string, time: string, seconds = "00") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const parsed = new Date(`${date}T${time}:${seconds}`);
  if (!Number.isFinite(parsed.getTime())) return null;
  const local = new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16) === `${date}T${time}` ? parsed : null;
}

function positiveInteger(value: string, max: number) {
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= max;
}

export function buildScheduledTiming(
  input: {
    date: string;
    time: string;
    frequency: ScheduledTransfer["frequency"];
    intervalDays: string;
    endDate: string;
    maxOccurrences: string;
  },
  now = Date.now(),
) {
  const first = localDateTime(input.date, input.time);
  if (first === null || first.getTime() <= now)
    throw new Error("Choisissez une date et une heure futures valides.");
  const firstExecutionAt = first.toISOString();
  if (input.frequency === "ONCE") return { firstExecutionAt };
  const interval = input.intervalDays.trim();
  const maximum = input.maxOccurrences.trim();
  const endDate = input.endDate.trim();
  if (input.frequency === "CUSTOM_DAYS" && !positiveInteger(interval, 365))
    throw new Error("Choisissez un intervalle compris entre 1 et 365 jours.");
  if (maximum !== "" && !positiveInteger(maximum, 10_000))
    throw new Error("Choisissez un maximum compris entre 1 et 10 000 virements.");
  const end = endDate === "" ? null : localDateTime(endDate, "23:59", "59");
  if (endDate !== "" && (end === null || end <= first))
    throw new Error("La date de fin doit être valide et ne pas précéder le premier virement.");
  return {
    firstExecutionAt,
    ...(input.frequency === "CUSTOM_DAYS" ? { intervalDays: Number(interval) } : {}),
    ...(maximum === "" ? {} : { maxOccurrences: Number(maximum) }),
    ...(end === null ? {} : { endsAt: end.toISOString() }),
  };
}
