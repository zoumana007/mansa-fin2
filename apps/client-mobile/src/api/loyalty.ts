import type { ClientSession } from "./client-session";

export interface ClientLoyaltyPointHistoryEntry {
  amount: string;
  createdAt: string;
  expiresAt: string | null;
  id: string;
  status: "PENDING" | "POSTED" | "REVERSED" | "BLOCKED";
  type: "EARN" | "REDEEM" | "EXPIRE" | "REVERSE" | "ADJUST" | "TRANSFER_IN" | "TRANSFER_OUT" | "LOCK" | "UNLOCK";
}

export interface ClientLoyaltyMembership {
  consentedAt: string | null;
  enrolledAt: string;
  history: ClientLoyaltyPointHistoryEntry[];
  id: string;
  points: { balance: string; nextExpiration: string | null; pendingBalance: string };
  program: {
    code: string;
    name: string;
    status: "ACTIVE" | "PAUSED" | "ENDED" | "ARCHIVED" | "CANCELLED" | "DRAFT" | "REVIEW" | "SCHEDULED";
    termsVersion: string;
    type: "POINTS" | "CASHBACK" | "COUPONS" | "DISCOUNTS" | "TIERED_STATUS" | "PARTNER_REWARDS" | "MISSIONS" | "HYBRID";
  };
  status: "ACTIVE" | "PAUSED";
}

export interface ClientLoyaltyRuntime { memberships: ClientLoyaltyMembership[]; }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseClientLoyaltyRuntime(payload: unknown): ClientLoyaltyRuntime {
  if (!isRecord(payload) || !Array.isArray(payload.memberships))
    throw new Error("Contrat fidélité non supporté.");
  for (const membership of payload.memberships) {
    if (!isRecord(membership) || typeof membership.id !== "string" || !isRecord(membership.program) ||
      typeof membership.program.name !== "string" || !isRecord(membership.points) ||
      typeof membership.points.balance !== "string" || typeof membership.points.pendingBalance !== "string" ||
      !Array.isArray(membership.history))
      throw new Error("Contrat fidélité non supporté.");
  }
  return payload as unknown as ClientLoyaltyRuntime;
}

export async function getClientLoyalty(
  session: ClientSession,
  fetcher: typeof fetch = fetch,
): Promise<ClientLoyaltyRuntime> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/loyalty/me`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error("La fidélité Mansa+ est indisponible.");
  return parseClientLoyaltyRuntime(payload);
}
