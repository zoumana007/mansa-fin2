export const STATEMENT_PERIOD_TYPES = [
  "DAY",
  "WEEK",
  "MONTH",
  "QUARTER",
  "YEAR",
  "CUSTOM_RANGE",
] as const;
export interface CalendarPeriodRequest {
  type: (typeof STATEMENT_PERIOD_TYPES)[number];
  anchorDate?: string;
  startDate?: string;
  endDate?: string;
}
export interface StatementCalendarContext {
  rule: "ACCOUNT_CALENDAR_V1";
  timeZone: string;
  timeZoneVersion: number;
  startDate: string;
  endDate: string;
  request: CalendarPeriodRequest;
}
/** Validate stored evidence without reinterpreting historical UTC bounds with a newer tz database. */
export function validateStoredStatementCalendar(
  value: unknown,
): asserts value is StatementCalendarContext {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Invalid stored calendar evidence");
  const context = value as Record<string, unknown>;
  if (
    context.rule !== "ACCOUNT_CALENDAR_V1" ||
    typeof context.timeZone !== "string" ||
    context.timeZone.length > 100 ||
    !(context.timeZone === "UTC" || /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$/.test(context.timeZone)) ||
    typeof context.timeZoneVersion !== "number" ||
    !Number.isSafeInteger(context.timeZoneVersion) ||
    context.timeZoneVersion < 1 ||
    typeof context.startDate !== "string" ||
    typeof context.endDate !== "string" ||
    context.endDate <= context.startDate ||
    typeof context.request !== "object" ||
    context.request === null ||
    Array.isArray(context.request)
  )
    throw new Error("Invalid stored calendar evidence");
  civil(context.startDate);
  civil(context.endDate);
  const request = context.request as Record<string, unknown>;
  if (!STATEMENT_PERIOD_TYPES.some((type) => type === request.type))
    throw new Error("Invalid stored calendar request");
  if (request.type === "CUSTOM_RANGE") {
    if (
      request.startDate !== context.startDate ||
      request.endDate !== context.endDate ||
      request.anchorDate !== undefined
    )
      throw new Error("Invalid stored custom period");
  } else {
    if (
      typeof request.anchorDate !== "string" ||
      request.startDate !== undefined ||
      request.endDate !== undefined
    )
      throw new Error("Invalid stored calendar anchor");
    civil(request.anchorDate);
  }
}
export function statementTimeZone(value: string) {
  if (
    typeof value !== "string" ||
    value.length > 100 ||
    !(value === "UTC" || /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$/.test(value))
  )
    throw new Error("Invalid account time zone");
  return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
}
function civil(value: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new Error("Invalid civil date");
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString().slice(0, 10) !== value ||
    value < "1900-01-01" ||
    value > "9998-12-31"
  )
    throw new Error("Invalid civil date");
  return timestamp;
}
function day(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

/** First instant of a civil day: earliest repeated midnight, or first valid time after a midnight gap. */
export function statementDayStart(value: string, zone: string): string {
  const target = civil(value),
    timeZone = statementTimeZone(zone);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    calendar: "iso8601",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = (instant: number) => {
    const fields = Object.fromEntries(
      formatter.formatToParts(instant).map((part) => [part.type, part.value]),
    );
    const field = (name: string) => {
      const value = fields[name];
      if (typeof value !== "string") throw new Error("Incomplete time zone formatting data");
      return value;
    };
    return {
      date: `${field("year")}-${field("month")}-${field("day")}`,
      time: `${field("hour")}:${field("minute")}:${field("second")}`,
      encoded: Date.UTC(
        Number(fields.year),
        Number(fields.month) - 1,
        Number(fields.day),
        Number(fields.hour),
        Number(fields.minute),
        Number(fields.second),
      ),
    };
  };
  const offsets = new Set<number>();
  for (let hour = -48; hour <= 48; hour++) {
    const instant = target + hour * 3600000;
    offsets.add(parts(instant).encoded - instant);
  }
  const midnights = [...offsets]
    .map((offset) => target - offset)
    .filter((instant) => {
      const local = parts(instant);
      return local.date === value && local.time === "00:00:00";
    });
  if (midnights.length > 0) return new Date(Math.min(...midnights)).toISOString();
  // A whole skipped civil day is invalid; never silently move the request to another day.
  for (let instant = target - 48 * 3600000; instant <= target + 48 * 3600000; instant += 3600000) {
    if (parts(instant).date !== value) continue;
    let low = instant - 3600000,
      high = instant;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (parts(middle).date >= value) high = middle;
      else low = middle + 1;
    }
    if (parts(low).date === value) return new Date(low).toISOString();
  }
  throw new Error("Civil day does not exist in the account time zone");
}
export function resolveStatementCalendar(
  request: CalendarPeriodRequest,
  zone: string,
  timeZoneVersion: number,
) {
  if (
    !STATEMENT_PERIOD_TYPES.includes(request.type) ||
    !Number.isSafeInteger(timeZoneVersion) ||
    timeZoneVersion < 1
  )
    throw new Error("Invalid calendar policy");
  let startDate: string, endDate: string;
  if (request.type === "CUSTOM_RANGE") {
    if (
      request.anchorDate !== undefined ||
      request.startDate === undefined ||
      request.endDate === undefined
    )
      throw new Error("Custom dates required");
    civil(request.startDate);
    civil(request.endDate);
    startDate = request.startDate;
    endDate = request.endDate;
  } else {
    if (
      request.anchorDate === undefined ||
      request.startDate !== undefined ||
      request.endDate !== undefined
    )
      throw new Error("Anchor date required");
    const anchor = new Date(civil(request.anchorDate));
    const year = anchor.getUTCFullYear(),
      month = anchor.getUTCMonth();
    let start = anchor.getTime(),
      end: number;
    switch (request.type) {
      case "DAY":
        end = start + 86400000;
        break;
      case "WEEK":
        start -= ((anchor.getUTCDay() + 6) % 7) * 86400000;
        end = start + 7 * 86400000;
        break;
      case "MONTH":
        start = Date.UTC(year, month, 1);
        end = Date.UTC(year, month + 1, 1);
        break;
      case "QUARTER":
        start = Date.UTC(year, Math.floor(month / 3) * 3, 1);
        end = Date.UTC(year, Math.floor(month / 3) * 3 + 3, 1);
        break;
      case "YEAR":
        start = Date.UTC(year, 0, 1);
        end = Date.UTC(year + 1, 0, 1);
        break;
    }
    startDate = day(start);
    endDate = day(end);
  }
  if (endDate <= startDate) throw new Error("Invalid calendar interval");
  const timeZone = statementTimeZone(zone);
  const calendarPeriod: StatementCalendarContext = {
    rule: "ACCOUNT_CALENDAR_V1",
    timeZone,
    timeZoneVersion,
    startDate,
    endDate,
    request: { ...request },
  };
  return {
    periodStart: statementDayStart(startDate, timeZone),
    periodEnd: statementDayStart(endDate, timeZone),
    calendarPeriod,
  };
}
