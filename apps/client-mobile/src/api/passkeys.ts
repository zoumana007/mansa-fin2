import type { ClientSession } from "./client-session";

export interface ClientPasskey {
  id: string;
  name: string | null;
  deviceType: string;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

function baseUrl(session: ClientSession): string {
  return session.apiBaseUrl.replace(/\/$/, "");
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
  const response = await fetcher(`${baseUrl(session)}/v1/identity/passkeys`, {
    headers: headers(session),
  });
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error("Passkeys impossibles à charger.");
  if (!Array.isArray(payload)) throw new Error("Réponse passkeys invalide.");
  return payload.map(parsePasskey);
}

export async function revokePasskey(
  session: ClientSession,
  passkeyId: string,
  reason: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const response = await fetcher(`${baseUrl(session)}/v1/identity/passkeys/${passkeyId}`, {
    method: "DELETE",
    headers: headers(session),
    body: JSON.stringify({ reason }),
  });
  if (response.status === 204) return;
  throw new Error(
    response.status === 403
      ? "Une authentification forte est requise pour révoquer cette passkey."
      : "Passkey impossible à révoquer.",
  );
}
