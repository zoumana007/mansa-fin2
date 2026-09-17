import type { ClientSession } from "./client-session";

export type JiniClientRoute =
  | "HOME"
  | "PAYMENTS"
  | "FINANCES"
  | "MANSA_PLUS"
  | "SERVICES"
  | "ACTIVITY";

export interface JiniContextEnvelope {
  schemaVersion: 1;
  surface: "CLIENT_MOBILE";
  route: JiniClientRoute;
  language: string;
  countryCode: string;
  appVersion: string;
  productKey?: string;
  resolvedAt: string;
}

type Fetcher = typeof fetch;

export async function resolveJiniContext(
  session: ClientSession,
  route: JiniClientRoute,
  fetcher: Fetcher = fetch,
): Promise<JiniContextEnvelope> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/jini/context`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ route, language: "fr", appVersion: "0.0.0" }),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le contexte Jini est indisponible.";
    throw new Error(message);
  }
  return payload as JiniContextEnvelope;
}
