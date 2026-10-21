import type { ClientSession } from "./client-session";
import {
  parseAccountStatementCalendar,
  parseStatementCalendarEvidence,
  type AccountStatementCalendar,
} from "./wallet-statement-periods";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";
import {
  DOCUMENT_REQUEST_TIMEOUT_MS,
  withDocumentRequestDeadline,
} from "./document-request-deadline";

export interface WalletStatementRequest {
  readonly walletId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly requestKey: string;
  readonly calendar?: AccountStatementCalendar;
}
export type WalletStatementPeriod = Pick<
  WalletStatementRequest,
  "periodStart" | "periodEnd" | "calendar"
>;
export function prepareWalletStatementPeriod(
  input: WalletStatementPeriod,
  now = Date.now(),
): Readonly<WalletStatementPeriod> {
  validateWalletStatementPeriod(input, now);
  return Object.freeze({
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    ...(input.calendar === undefined
      ? {}
      : { calendar: parseAccountStatementCalendar(input.calendar) }),
  });
}

/** Only identity is exposed here: monetary values remain in the verified PDF. */
export interface RequestedWalletStatement {
  /** Optional for confirmations saved by previous application versions. */
  documentId?: string;
  publicReference: string;
  sourceSnapshotHash: string;
  status: "GENERATING";
  officiallyIssued: false;
  artifactArchived: boolean;
}

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const uuid4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function utc(value: string): number {
  const timestamp = Date.parse(value);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString() !== value
  ) {
    throw new Error("Choisissez une période UTC valide pour le relevé.");
  }
  return timestamp;
}

/** Keep this immutable intent for retries; never regenerate its key after a timeout. */
export function prepareWalletStatementRequest(
  input: WalletStatementRequest,
  now = Date.now(),
): Readonly<WalletStatementRequest> {
  if (!uuid.test(input.walletId) || !uuid4.test(input.requestKey)) {
    throw new Error("La référence du compte ou de la demande est invalide.");
  }
  const period = prepareWalletStatementPeriod(input, now);
  return Object.freeze({
    walletId: input.walletId,
    ...period,
    requestKey: input.requestKey,
  });
}

export function validateWalletStatementPeriod(
  input: Pick<WalletStatementRequest, "periodStart" | "periodEnd">,
  now = Date.now(),
): void {
  const start = utc(input.periodStart);
  const end = utc(input.periodEnd);
  if (!Number.isFinite(now) || end <= start || end > now || end - start > 366 * 86_400_000) {
    throw new Error("Choisissez une période passée de 366 jours au maximum.");
  }
}

export async function requestWalletStatement(
  session: ClientSession,
  input: WalletStatementRequest,
  fetcher: typeof fetch = fetch,
  timeoutMs = DOCUMENT_REQUEST_TIMEOUT_MS,
): Promise<RequestedWalletStatement> {
  const intent = prepareWalletStatementRequest(input);
  return withDocumentRequestDeadline(
    (signal) => requestWalletStatementWithSignal(session, intent, fetcher, signal),
    timeoutMs,
  );
}

async function requestWalletStatementWithSignal(
  session: ClientSession,
  input: WalletStatementRequest,
  fetcher: typeof fetch,
  signal: AbortSignal,
): Promise<RequestedWalletStatement> {
  const intent = prepareWalletStatementRequest(input);
  // Reuse the PDF destination checks; never send credentials to arbitrary protocols.
  const base = walletStatementApiBaseUrl(session);
  const response = await fetcher(
    `${base}/v1/financial-documents/me/wallets/${intent.walletId}/statements`,
    {
      method: "POST",
      signal,
      redirect: "error",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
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
      }),
    },
  ).catch(() => {
    throw new Error(
      "Connexion interrompue. Réessayez avec la même demande pour éviter un doublon.",
    );
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error("Reconnectez-vous pour demander votre relevé.");
    if (response.status === 403)
      throw new Error(
        "La demande de relevé nécessite une authentification renforcée et les autorisations adaptées.",
      );
    if (response.status === 409)
      throw new Error(
        "Cette demande ne correspond pas à la période ou à la configuration actuelle du compte. Conservez-la pour vérifier son état sans créer de doublon.",
      );
    throw new Error("Le relevé n’a pas pu être confirmé. Réessayez avec la même demande.");
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("La réponse du relevé est invalide. Réessayez avec la même demande.");
  }
  return parseRequestedWalletStatement(payload, intent);
}

/** Shared strict confirmation parser for creation and terminal recovery responses. */
export function parseRequestedWalletStatement(
  payload: unknown,
  intent: WalletStatementRequest,
): RequestedWalletStatement {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new Error("La réponse du relevé est invalide.");
  }
  const value = payload as Record<string, unknown>;
  if (intent.calendar !== undefined) {
    const calendar = parseStatementCalendarEvidence(value.calendarPeriod);
    if (JSON.stringify(calendar) !== JSON.stringify(intent.calendar))
      throw new Error("Le fuseau ou la période du relevé retourné ne correspond pas à la demande.");
  } else if (value.calendarPeriod !== undefined)
    throw new Error("Le relevé retourné comporte une période calendaire inattendue.");
  if (
    (value.documentId !== undefined &&
      (typeof value.documentId !== "string" || !uuid.test(value.documentId))) ||
    value.kind !== "WALLET_LEDGER_STATEMENT_V1" ||
    value.version !== 1 ||
    value.walletId !== intent.walletId ||
    value.periodStart !== intent.periodStart ||
    value.periodEnd !== intent.periodEnd ||
    value.status !== "GENERATING" ||
    value.officiallyIssued !== false ||
    typeof value.artifactArchived !== "boolean" ||
    typeof value.publicReference !== "string" ||
    !/^fnd_[a-f0-9]{40}$/.test(value.publicReference) ||
    typeof value.sourceSnapshotHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.sourceSnapshotHash)
  ) {
    throw new Error("Le relevé retourné ne correspond pas à la demande.");
  }
  return {
    ...(typeof value.documentId === "string" ? { documentId: value.documentId } : {}),
    publicReference: value.publicReference,
    sourceSnapshotHash: value.sourceSnapshotHash,
    status: "GENERATING",
    officiallyIssued: false,
    artifactArchived: value.artifactArchived,
  };
}
