import { BadRequestException } from "@nestjs/common";

export function nextSavingsRuleOccurrence(
  rule: {
    frequency: "WEEKLY" | "MONTHLY" | "CUSTOM_DAYS";
    intervalDays: number | null;
    endsAt: Date | null;
    maxOccurrences: number | null;
    completedOccurrences: number;
  },
  occurrenceAt: Date,
  anchorAt: Date,
): Date | null {
  if (
    !["WEEKLY", "MONTHLY", "CUSTOM_DAYS"].includes(rule.frequency) ||
    !Number.isFinite(occurrenceAt.getTime()) ||
    !Number.isFinite(anchorAt.getTime()) ||
    !Number.isSafeInteger(rule.completedOccurrences) ||
    rule.completedOccurrences < 0 ||
    (rule.maxOccurrences !== null &&
      (!Number.isSafeInteger(rule.maxOccurrences) || rule.maxOccurrences < 1)) ||
    (rule.endsAt !== null && !Number.isFinite(rule.endsAt.getTime()))
  )
    throw new BadRequestException("Invalid savings rule calendar");
  if (rule.maxOccurrences !== null && rule.completedOccurrences + 1 >= rule.maxOccurrences)
    return null;
  const next = new Date(occurrenceAt);
  if (rule.frequency === "MONTHLY") {
    next.setUTCMonth(next.getUTCMonth() + 1, 1);
    const monthEnd = new Date(next);
    monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
    next.setUTCDate(Math.min(anchorAt.getUTCDate(), monthEnd.getUTCDate()));
  } else if (rule.frequency === "WEEKLY") next.setUTCDate(next.getUTCDate() + 7);
  else if (
    rule.intervalDays !== null &&
    Number.isSafeInteger(rule.intervalDays) &&
    rule.intervalDays > 0
  )
    next.setUTCDate(next.getUTCDate() + rule.intervalDays);
  else throw new BadRequestException("Invalid savings rule frequency");
  if (!Number.isFinite(next.getTime()) || next <= occurrenceAt)
    throw new BadRequestException("Savings rule calendar overflow");
  return rule.endsAt !== null && next > rule.endsAt ? null : next;
}
