import type { ClientSession } from "./client-session";
import type { ClientKycStatus } from "./profile";

type Fetcher = typeof fetch;

async function parseResponse(
  response: Response,
  fallbackMessage: string,
): Promise<ClientKycStatus> {
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : fallbackMessage;
    throw new Error(message);
  }
  return payload as ClientKycStatus;
}

export async function startInitialKyc(
  session: ClientSession,
  countryCode: string,
  fetcher: Fetcher = fetch,
): Promise<ClientKycStatus> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/kyc/me/start`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ countryCode: countryCode.toUpperCase(), requestedLevel: "LEVEL_1" }),
  });
  return parseResponse(response, "La vérification d’identité ne peut pas être démarrée.");
}
