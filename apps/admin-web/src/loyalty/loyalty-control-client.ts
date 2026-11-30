import type { ControlSession } from "../auth/control-session";

export type LoyaltyProgramStatus =
  "DRAFT" | "REVIEW" | "SCHEDULED" | "ACTIVE" | "PAUSED" | "ENDED" | "ARCHIVED" | "CANCELLED";
export interface LoyaltyProgramSummary {
  code: string;
  countryCode: string;
  id: string;
  name: string;
  requiresConsent: boolean;
  status: LoyaltyProgramStatus;
  termsVersion: string;
  type:
    | "POINTS"
    | "CASHBACK"
    | "COUPONS"
    | "DISCOUNTS"
    | "TIERED_STATUS"
    | "PARTNER_REWARDS"
    | "MISSIONS"
    | "HYBRID";
  validFrom: string | null;
  validUntil: string | null;
}
export interface LoyaltyProgramInput {
  code: string;
  countryCode: string;
  name: string;
  reason: string;
  requiresConsent: boolean;
  termsVersion: string;
  type: LoyaltyProgramSummary["type"];
  validFrom?: string;
  validUntil?: string;
}
function can(session: ControlSession, permission: string) {
  return session.access.mfaVerified && session.access.permissions.has(permission);
}
export function canReadLoyalty(session: ControlSession) {
  return can(session, "loyalty.program.read");
}
export function canCreateLoyalty(session: ControlSession) {
  return can(session, "loyalty.program.create");
}
async function request<T>(session: ControlSession, path: string, init: RequestInit = {}) {
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/admin/loyalty/programs${path}`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
    },
  );
  if (!response.ok) throw new Error("La gouvernance fidélité a échoué.");
  return (await response.json()) as T;
}
export function listLoyaltyPrograms(session: ControlSession) {
  return request<LoyaltyProgramSummary[]>(session, "");
}
export function createLoyaltyProgram(session: ControlSession, input: LoyaltyProgramInput) {
  return request<LoyaltyProgramSummary>(session, "/drafts", {
    body: JSON.stringify(input),
    method: "POST",
  });
}
export function transitionLoyaltyProgram(
  session: ControlSession,
  id: string,
  action: "submit" | "review" | "activate" | "pause",
  reason: string,
) {
  return request<LoyaltyProgramSummary>(session, `/${encodeURIComponent(id)}/${action}`, {
    body: JSON.stringify({ reason }),
    method: "POST",
  });
}
