import type { ClientSession } from "./client-session";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";
import {
  DOCUMENT_REQUEST_TIMEOUT_MS,
  withDocumentRequestDeadline,
} from "./document-request-deadline";
import {
  prepareStatementCalendarRequest,
  type StatementCalendarRequest,
} from "./wallet-statement-periods";
import {
  parseRequestedWalletStatement,
  prepareWalletStatementRequest,
  type RequestedWalletStatement,
  type WalletStatementRequest,
} from "./wallet-statements";

export type StatementAbandonment =
  { outcome: "ABANDONED" } | { outcome: "CREATED"; statement: RequestedWalletStatement };

/** Explicit terminal arbitration, never a GET/404 inference or an automatic retry action. */
export async function abandonWalletStatement(
  session: ClientSession,
  input: WalletStatementRequest,
  fetcher: typeof fetch = fetch,
  timeoutMs = DOCUMENT_REQUEST_TIMEOUT_MS,
): Promise<StatementAbandonment> {
  const intent = prepareWalletStatementRequest(input);
  const request = {
    periodStart: intent.periodStart,
    periodEnd: intent.periodEnd,
    requestKey: intent.requestKey,
    ...(intent.calendar === undefined
      ? {}
      : {
          calendar: {
            expectedVersion: intent.calendar.expectedVersion,
            period: intent.calendar.period,
          },
        }),
  };
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(
      `${walletStatementApiBaseUrl(session)}/v1/financial-documents/me/wallets/${intent.walletId}/statements/abandon`,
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
      throw new Error(
        "Connexion interrompue. Conservez la même demande pour vérifier son abandon.",
      );
    });
    if (!response.ok)
      throw new Error("L’abandon n’a pas pu être confirmé. La demande est conservée.");
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error("La confirmation d’abandon est invalide.");
    }
    if (typeof payload !== "object" || payload === null || Array.isArray(payload))
      throw new Error("La confirmation d’abandon est invalide.");
    const value = payload as Record<string, unknown>;
    if (value.outcome === "CREATED")
      return {
        outcome: "CREATED",
        statement: parseRequestedWalletStatement(value.statement, intent),
      };
    // Canonical request construction makes comparisons independent of JSON field order.
    if (
      value.outcome !== "ABANDONED" ||
      value.walletId !== intent.walletId ||
      typeof value.request !== "object" ||
      value.request === null ||
      Array.isArray(value.request)
    )
      throw new Error("La confirmation d’abandon ne correspond pas à la demande.");
    const returned = value.request as Record<string, unknown>;
    if (
      returned.periodStart !== request.periodStart ||
      returned.periodEnd !== request.periodEnd ||
      returned.requestKey !== request.requestKey ||
      (request.calendar === undefined
        ? returned.calendar !== undefined
        : !sameCalendar(returned.calendar, request.calendar))
    )
      throw new Error("La confirmation d’abandon ne correspond pas à la demande.");
    return { outcome: "ABANDONED" };
  }, timeoutMs);
}

function sameCalendar(
  raw: unknown,
  expected: { expectedVersion: number; period: StatementCalendarRequest },
) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return false;
  const value = raw as Record<string, unknown>;
  // Compare only the validated civil intent; never resolve new timezone offsets here.
  return (
    value.expectedVersion === expected.expectedVersion &&
    statementPeriodMatches(value.period, expected.period)
  );
}

function statementPeriodMatches(raw: unknown, expected: unknown) {
  try {
    return JSON.stringify(prepareStatementCalendarRequest(raw)) === JSON.stringify(expected);
  } catch {
    return false;
  }
}
