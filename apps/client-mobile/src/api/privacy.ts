import type { ClientSession } from "./client-session";
import { requestPrivateAccount } from "./private-account-request";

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

const path = "/v1/privacy/requests/me";
const privacyError =
  "Impossible de confirmer la demande de confidentialité. Vérifiez son état avant de réessayer.";

export async function listClientPrivacyRequests(session: ClientSession, fetcher: Fetcher = fetch) {
  const items = await requestPrivateAccount<ClientPrivacyRequest[]>(
    session,
    path,
    { method: "GET", error: privacyError },
    fetcher,
  );
  if (!Array.isArray(items)) throw new Error(privacyError);
  return items;
}

export async function createClientPrivacyRequest(
  session: ClientSession,
  input: { type: ClientPrivacyRequestType; description: string; idempotencyKey: string },
  fetcher: Fetcher = fetch,
) {
  const body = {
    type: input.type,
    description: input.description.trim(),
    idempotencyKey: input.idempotencyKey,
  };
  const saved = await requestPrivateAccount<ClientPrivacyRequest | null>(
    session,
    path,
    {
      method: "POST",
      body,
      error: privacyError,
    },
    fetcher,
  );
  if (
    !saved ||
    typeof saved.id !== "string" ||
    saved.type !== body.type ||
    saved.description !== body.description
  )
    throw new Error(privacyError);
  return saved;
}

export async function cancelClientPrivacyRequest(
  session: ClientSession,
  item: Pick<ClientPrivacyRequest, "id" | "version">,
  fetcher: Fetcher = fetch,
) {
  if (item.id === "" || item.id === "." || item.id === "..") throw new Error(privacyError);
  const { id, version } = item;
  const saved = await requestPrivateAccount<ClientPrivacyRequest | null>(
    session,
    `${path}/${encodeURIComponent(id)}/cancel`,
    { method: "POST", body: { expectedVersion: version }, error: privacyError },
    fetcher,
  );
  if (saved?.id !== id || saved.status !== "CANCELLED" || saved.version !== version + 1)
    throw new Error(privacyError);
  return saved;
}
