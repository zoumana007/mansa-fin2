export function nextScheduledOccurrence(
  schedule: {
    frequency: "ONCE" | "WEEKLY" | "MONTHLY" | "CUSTOM_DAYS";
    intervalDays: number | null;
    endsAt: Date | null;
    maxOccurrences: number | null;
    completedOccurrences: number;
  },
  current: Date,
  firstOccurrence: Date,
): Date | null {
  if (
    schedule.frequency === "ONCE" ||
    (schedule.maxOccurrences !== null &&
      schedule.completedOccurrences + 1 >= schedule.maxOccurrences)
  )
    return null;

  const next = new Date(current);
  if (schedule.frequency === "WEEKLY") next.setUTCDate(next.getUTCDate() + 7);
  else if (schedule.frequency === "CUSTOM_DAYS") {
    if (schedule.intervalDays === null || schedule.intervalDays < 1) return null;
    next.setUTCDate(next.getUTCDate() + schedule.intervalDays);
  } else {
    // Clamp only this occurrence. The following month still uses the original day.
    next.setUTCMonth(next.getUTCMonth() + 1, 1);
    const lastDay = new Date(next);
    lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
    next.setUTCDate(Math.min(firstOccurrence.getUTCDate(), lastDay.getUTCDate()));
  }
  return schedule.endsAt !== null && next > schedule.endsAt ? null : next;
}
