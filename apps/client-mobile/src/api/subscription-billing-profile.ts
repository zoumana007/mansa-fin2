import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

export interface ClientSubscriptionBillingProfile {
  countryCode: string;
  legalName: string;
  taxIdentifier: string | null;
  address: Record<string, unknown>;
  active: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readResponse(
  session: ClientSession,
  countryCode: string,
  init: RequestInit,
  fetcher: typeof fetch,
): Promise<ClientSubscriptionBillingProfile | null> {
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new Error("Pays de facturation invalide.");
  const read = init.method !== "POST";
  const query = read ? `?countryCode=${countryCode}` : "";
  const response = await fetcher(
    `${walletStatementApiBaseUrl(session)}/v1/subscriptions/billing-profile${query}`,
    {
      ...init,
      redirect: "error",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
    },
  );
  if (!response.ok) {
    throw new Error(
      response.status === 401
        ? "Reconnectez-vous pour gérer vos coordonnées de facturation."
        : "Le profil de facturation est indisponible.",
    );
  }
  const body = await response.text();
  // Nest peut représenter un profil absent par une réponse vide.
  if (read && body === "") return null;
  const invalid = "Réponse de facturation invalide.";
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new Error(invalid);
  }
  if (read && payload === null) return null;
  if (
    !isRecord(payload) ||
    payload.countryCode !== countryCode ||
    typeof payload.legalName !== "string" ||
    (payload.taxIdentifier !== null && typeof payload.taxIdentifier !== "string") ||
    typeof payload.active !== "boolean" ||
    !isRecord(payload.address)
  )
    throw new Error(invalid);
  return {
    countryCode,
    legalName: payload.legalName,
    taxIdentifier: payload.taxIdentifier,
    address: payload.address,
    active: payload.active,
  };
}

function request(
  session: ClientSession,
  countryCode: string,
  init: RequestInit,
  fetcher: typeof fetch,
  timeoutMs?: number,
) {
  const caller = init.signal;
  if (caller == null) {
    return withDocumentRequestDeadline((deadlineSignal) => {
      return readResponse(session, countryCode, { ...init, signal: deadlineSignal }, fetcher);
    }, timeoutMs);
  }
  const controller = new AbortController();
  const abort = () => {
    controller.abort();
  };
  caller.addEventListener("abort", abort, { once: true });
  return withDocumentRequestDeadline((deadlineSignal) => {
    deadlineSignal.addEventListener("abort", abort, { once: true });
    if (caller.aborted) throw new Error("Lecture des coordonnées annulée.");
    return readResponse(session, countryCode, { ...init, signal: controller.signal }, fetcher);
  }, timeoutMs).finally(() => {
    caller.removeEventListener("abort", abort);
  });
}

export function getSubscriptionBillingProfile(
  session: ClientSession,
  countryCode: string,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
  timeoutMs?: number,
) {
  return request(session, countryCode, signal === undefined ? {} : { signal }, fetcher, timeoutMs);
}

export function saveSubscriptionBillingProfile(
  session: ClientSession,
  input: {
    countryCode: string;
    legalName: string;
    taxIdentifier?: string | null;
    address: Record<string, unknown>;
  },
  fetcher: typeof fetch = fetch,
  timeoutMs?: number,
) {
  return request(
    session,
    input.countryCode,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    fetcher,
    timeoutMs,
  );
}
