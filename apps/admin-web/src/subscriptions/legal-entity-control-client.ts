import type { ControlSession } from "../auth/control-session";

export interface SubscriptionLegalEntity {
  id: string;
  ownerType: string;
  ownerReference: string;
  countryCode: string;
  legalName: string;
  taxIdentifier: string | null;
  address: Record<string, unknown>;
  legalMentions: string | null;
  active: boolean;
  updatedAt: string;
}

export function canReadSubscriptionLegalEntities(session: ControlSession) {
  return (
    session.access.mfaVerified && session.access.permissions.has("subscription.legal_entity.read")
  );
}

export function canWriteSubscriptionLegalEntities(session: ControlSession) {
  return (
    session.access.mfaVerified && session.access.permissions.has("subscription.legal_entity.write")
  );
}

async function request<T>(session: ControlSession, init: RequestInit = {}): Promise<T> {
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/admin/subscriptions/legal-entities`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
    },
  );
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "La configuration légale est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export function listSubscriptionLegalEntities(session: ControlSession) {
  return request<SubscriptionLegalEntity[]>(session);
}

export function saveSubscriptionLegalEntity(
  session: ControlSession,
  input: Omit<SubscriptionLegalEntity, "id" | "updatedAt">,
) {
  return request<SubscriptionLegalEntity>(session, { method: "POST", body: JSON.stringify(input) });
}
