import type { ClientSession } from "./client-session";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";
import {
  DOCUMENT_REQUEST_TIMEOUT_MS,
  withDocumentRequestDeadline,
} from "./document-request-deadline";

export interface StatementCalendarRequest {
  readonly type: "DAY" | "WEEK" | "MONTH" | "QUARTER" | "YEAR" | "CUSTOM_RANGE";
  readonly anchorDate?: string;
  readonly startDate?: string;
  readonly endDate?: string;
}
/** timeZone/local dates are client evidence, not extra fields sent to the creation DTO. */
export interface AccountStatementCalendar {
  readonly expectedVersion: number;
  readonly period: StatementCalendarRequest;
  readonly timeZone: string;
  readonly startDate: string;
  readonly endDate: string;
}
const invalid = () =>
  new Error("La période calendaire du compte est invalide. Actualisez les périodes proposées.");
function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
}
function date(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "1900-01-01" ||
    value > "9998-12-31"
  )
    throw invalid();
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value)
    throw invalid();
  return value;
}
export function prepareStatementCalendarRequest(
  input: unknown,
): Readonly<StatementCalendarRequest> {
  const value = object(input);
  if (value.type === "CUSTOM_RANGE") {
    const startDate = date(value.startDate),
      endDate = date(value.endDate);
    if (value.anchorDate !== undefined || endDate <= startDate) throw invalid();
    return Object.freeze({ type: "CUSTOM_RANGE", startDate, endDate });
  }
  if (
    !["DAY", "WEEK", "MONTH", "QUARTER", "YEAR"].some((type) => type === value.type) ||
    value.startDate !== undefined ||
    value.endDate !== undefined
  )
    throw invalid();
  const type = value.type as Exclude<StatementCalendarRequest["type"], "CUSTOM_RANGE">;
  return Object.freeze({ type, anchorDate: date(value.anchorDate) });
}
export function parseAccountStatementCalendar(input: unknown): Readonly<AccountStatementCalendar> {
  const value = object(input),
    period = prepareStatementCalendarRequest(value.period);
  if (
    typeof value.expectedVersion !== "number" ||
    !Number.isSafeInteger(value.expectedVersion) ||
    value.expectedVersion < 1 ||
    typeof value.timeZone !== "string" ||
    value.timeZone.length > 100 ||
    !(value.timeZone === "UTC" || /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+$/.test(value.timeZone))
  )
    throw invalid();
  const startDate = date(value.startDate),
    endDate = date(value.endDate);
  if (
    endDate <= startDate ||
    (period.type === "CUSTOM_RANGE" &&
      (period.startDate !== startDate || period.endDate !== endDate))
  )
    throw invalid();
  if (period.type !== "CUSTOM_RANGE") {
    const anchor = new Date(`${period.anchorDate ?? ""}T00:00:00.000Z`),
      year = anchor.getUTCFullYear(),
      month = anchor.getUTCMonth();
    let start = anchor.getTime(),
      end: number;
    switch (period.type) {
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
    if (
      new Date(start).toISOString().slice(0, 10) !== startDate ||
      new Date(end).toISOString().slice(0, 10) !== endDate
    )
      throw invalid();
  }
  return Object.freeze({
    expectedVersion: value.expectedVersion,
    period,
    timeZone: value.timeZone,
    startDate,
    endDate,
  });
}
export function parseStatementCalendarEvidence(input: unknown): Readonly<AccountStatementCalendar> {
  const value = object(input);
  if (value.rule !== "ACCOUNT_CALENDAR_V1") throw invalid();
  return parseAccountStatementCalendar({
    expectedVersion: value.timeZoneVersion,
    period: value.request,
    timeZone: value.timeZone,
    startDate: value.startDate,
    endDate: value.endDate,
  });
}

/** Read-only resolution: creates neither a statement nor an idempotency key. */
export async function resolveWalletStatementPeriod(
  session: ClientSession,
  walletId: string,
  input: StatementCalendarRequest,
  fetcher: typeof fetch = fetch,
  timeoutMs = DOCUMENT_REQUEST_TIMEOUT_MS,
) {
  const request = prepareStatementCalendarRequest(input);
  return withDocumentRequestDeadline(async (signal) => {
    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(walletId)
    )
      throw invalid();
    const response = await fetcher(
      `${walletStatementApiBaseUrl(session)}/v1/financial-documents/me/wallets/${walletId}/statement-periods/resolve`,
      {
        method: "POST",
        signal,
        redirect: "error",
        headers: {
          authorization: `Bearer ${session.accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(request),
      },
    ).catch(() => {
      throw new Error("Connexion interrompue. Réessayez de charger la période du compte.");
    });
    if (!response.ok)
      throw new Error(
        "Période indisponible : vérifiez votre connexion, vos autorisations et choisissez une période terminée.",
      );
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw invalid();
    }
    const value = object(payload),
      calendar = parseStatementCalendarEvidence(value.calendarPeriod);
    if (
      value.walletId !== walletId ||
      JSON.stringify(calendar.period) !== JSON.stringify(request) ||
      typeof value.periodStart !== "string" ||
      typeof value.periodEnd !== "string"
    )
      throw invalid();
    for (const bound of [value.periodStart, value.periodEnd]) {
      const parsed = new Date(bound);
      if (
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(bound) ||
        !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString() !== bound
      )
        throw invalid();
    }
    if (
      value.periodEnd <= value.periodStart ||
      Date.parse(value.periodEnd) > Date.now() ||
      Date.parse(value.periodEnd) - Date.parse(value.periodStart) > 366 * 86400000
    )
      throw invalid();
    return Object.freeze({ periodStart: value.periodStart, periodEnd: value.periodEnd, calendar });
  }, timeoutMs);
}
