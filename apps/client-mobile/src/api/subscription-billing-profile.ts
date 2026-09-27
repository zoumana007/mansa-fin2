import type { ClientSession } from "./client-session";

export interface ClientSubscriptionBillingProfile {
  countryCode: string;
  legalName: string;
  taxIdentifier: string | null;
  address: Record<string, unknown>;
  active: boolean;
}

async function request<T>(session: ClientSession, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/subscriptions/billing-profile${path}`, {
    ...init,
    headers: { authorization: `Bearer ${session.accessToken}`, "content-type": "application/json" },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message = typeof payload === "object" && payload !== null && "message" in payload
      ? String(payload.message) : "Le profil de facturation est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export function getSubscriptionBillingProfile(session: ClientSession, countryCode: string) {
  return request<ClientSubscriptionBillingProfile | null>(session, `?countryCode=${encodeURIComponent(countryCode)}`);
}

export function saveSubscriptionBillingProfile(session: ClientSession, input: {
  countryCode: string; legalName: string; taxIdentifier?: string | null; address: Record<string, unknown>;
}) {
  return request<ClientSubscriptionBillingProfile>(session, "", { method: "POST", body: JSON.stringify(input) });
}
