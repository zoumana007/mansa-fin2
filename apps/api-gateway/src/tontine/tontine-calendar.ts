import { ConflictException } from "@nestjs/common";

export function buildTontineCalendar(
  startAt: Date,
  frequency: string,
  turnCount: number,
  dueTime: unknown,
  gracePeriodMinutes: number | null,
) {
  if (!Number.isFinite(startAt.getTime()) || !Number.isSafeInteger(turnCount) || turnCount < 1) {
    throw new ConflictException("Tontine calendar configuration is invalid");
  }
  if (
    gracePeriodMinutes !== null &&
    (!Number.isSafeInteger(gracePeriodMinutes) || gracePeriodMinutes < 0)
  ) {
    throw new ConflictException("Tontine grace period is invalid");
  }
  if (
    dueTime !== null &&
    dueTime !== undefined &&
    (typeof dueTime !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(dueTime))
  ) {
    throw new ConflictException("Tontine contribution due time is invalid");
  }
  if (!["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY"].includes(frequency)) {
    throw new ConflictException("Custom schedule requires a dedicated calendar workflow");
  }

  const boundary = (index: number) => {
    const date = new Date(startAt);
    if (frequency === "MONTHLY") {
      // Always anchor to the original day: January 31 -> February 28 -> March 31.
      date.setUTCMonth(date.getUTCMonth() + index, 1);
      const monthEnd = new Date(date);
      monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
      date.setUTCDate(Math.min(startAt.getUTCDate(), monthEnd.getUTCDate()));
    } else {
      const days = frequency === "DAILY" ? 1 : frequency === "WEEKLY" ? 7 : 14;
      date.setUTCDate(date.getUTCDate() + index * days);
    }
    return date;
  };

  return Array.from({ length: turnCount }, (_, index) => {
    const opensAt = boundary(index);
    const dueAt = boundary(index + 1);
    if (typeof dueTime === "string") {
      const hours = Number(dueTime.slice(0, 2));
      const minutes = Number(dueTime.slice(3, 5));
      dueAt.setUTCHours(hours, minutes, 0, 0);
    }
    const graceEndsAt =
      gracePeriodMinutes === null ? null : new Date(dueAt.getTime() + gracePeriodMinutes * 60_000);
    if (
      !Number.isFinite(opensAt.getTime()) ||
      !Number.isFinite(dueAt.getTime()) ||
      dueAt <= opensAt ||
      (graceEndsAt !== null && !Number.isFinite(graceEndsAt.getTime()))
    ) {
      throw new ConflictException("Tontine calendar dates are invalid");
    }
    return { opensAt, dueAt, graceEndsAt };
  });
}
