import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

export interface ClientPasskey {
  id: string;
  name: string | null;
  deviceType: string;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

function headers(session: ClientSession): HeadersInit {
  return { authorization: `Bearer ${session.accessToken}`, "content-type": "application/json" };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePasskey(value: unknown): ClientPasskey {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    (value.name !== null && typeof value.name !== "string") ||
    typeof value.deviceType !== "string" ||
    typeof value.backedUp !== "boolean" ||
    typeof value.createdAt !== "string" ||
    (value.lastUsedAt !== null && typeof value.lastUsedAt !== "string")
  ) {
    throw new Error("Passkey invalide reçue du serveur.");
  }
  return value as unknown as ClientPasskey;
}

export async function listPasskeys(
  session: ClientSession,
  fetcher: typeof fetch = fetch,
): Promise<ClientPasskey[]> {
  const url = `${walletStatementApiBaseUrl(session)}/v1/identity/passkeys`;
  const requestHeaders = headers(session);
  const payload = await withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(url, {
      headers: requestHeaders,
      signal,
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Passkeys impossibles à charger.");
    return (await response.json()) as unknown;
  });
  if (!Array.isArray(payload)) throw new Error("Réponse passkeys invalide.");
  return payload.map(parsePasskey);
}

export async function revokePasskey(
  session: ClientSession,
  passkeyId: string,
  reason: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (passkeyId === "" || passkeyId === "." || passkeyId === "..")
    throw new Error("La référence de la passkey est invalide.");
  const url = `${walletStatementApiBaseUrl(session)}/v1/identity/passkeys/${encodeURIComponent(passkeyId)}`;
  const requestHeaders = headers(session);
  const body = JSON.stringify({ reason });
  const status = await withDocumentRequestDeadline(
    async (signal) =>
      (
        await fetcher(url, {
          method: "DELETE",
          headers: requestHeaders,
          body,
          signal,
          redirect: "error",
          cache: "no-store",
        })
      ).status,
  );
  if (status === 204) return;
  throw new Error(
    status === 403
      ? "Une authentification forte est requise pour révoquer cette passkey."
      : "Passkey impossible à révoquer.",
  );
}
