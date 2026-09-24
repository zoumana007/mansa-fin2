import type { ClientSession } from "./client-session";

export type ClientPrivacyRequestType =
  | "ACCESS"
  | "RECTIFICATION"
  | "ERASURE"
  | "RESTRICTION"
  | "OBJECTION"
  | "PORTABILITY"
  | "WITHDRAWAL"
  | "AUTOMATED_DECISION_CONTEST"
  | "COMPLAINT";

export interface ClientPrivacyRequest {
  id: string;
  publicReference: string;
  type: ClientPrivacyRequestType;
  status: string;
  description: string;
  countryCode: string;
  environment: string;
  identityVerifiedAt: string;
  version: number;
  cancelledAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

type Fetcher = typeof fetch;

function createPrivacyIdempotencyKey(): string {
  const identifier = globalThis.crypto?.randomUUID?.();
  return identifier === undefined
    ? `mobile-privacy-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
    : `mobile-privacy-${identifier}`;
}

async function request<T>(
  session: ClientSession,
  path: string,
  init: RequestInit,
  fetcher: Fetcher,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(init.body === undefined ? {} : { "content-type": "application/json" }),
    },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les demandes de confidentialité sont momentanément indisponibles.";
    throw new Error(message);
  }
  return payload as T;
}

export function listClientPrivacyRequests(session: ClientSession, fetcher: Fetcher = fetch) {
  return request<ClientPrivacyRequest[]>(session, "/v1/privacy/requests/me", {}, fetcher);
}

export function createClientPrivacyRequest(
  session: ClientSession,
  input: { type: ClientPrivacyRequestType; description: string; idempotencyKey?: string },
  fetcher: Fetcher = fetch,
) {
  return request<ClientPrivacyRequest>(session, "/v1/privacy/requests/me", {
    method: "POST",
    body: JSON.stringify({
      type: input.type,
      description: input.description.trim(),
      idempotencyKey: input.idempotencyKey ?? createPrivacyIdempotencyKey(),
    }),
  }, fetcher);
}

export function cancelClientPrivacyRequest(
  session: ClientSession,
  item: Pick<ClientPrivacyRequest, "id" | "version">,
  fetcher: Fetcher = fetch,
) {
  return request<ClientPrivacyRequest>(
    session,
    `/v1/privacy/requests/me/${encodeURIComponent(item.id)}/cancel`,
    { method: "POST", body: JSON.stringify({ expectedVersion: item.version }) },
    fetcher,
  );
}
