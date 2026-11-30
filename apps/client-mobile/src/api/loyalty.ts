import type { ClientSession } from "./client-session";

export interface ClientLoyaltyPointHistoryEntry {
  amount: string;
  createdAt: string;
  expiresAt: string | null;
  id: string;
  status: "PENDING" | "POSTED" | "REVERSED" | "BLOCKED";
  type:
    | "EARN"
    | "REDEEM"
    | "EXPIRE"
    | "REVERSE"
    | "ADJUST"
    | "TRANSFER_IN"
    | "TRANSFER_OUT"
    | "LOCK"
    | "UNLOCK";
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
    status:
      "ACTIVE" | "PAUSED" | "ENDED" | "ARCHIVED" | "CANCELLED" | "DRAFT" | "REVIEW" | "SCHEDULED";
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
  };
  status: "ACTIVE" | "PAUSED";
}

export interface ClientLoyaltyRuntime {
  memberships: ClientLoyaltyMembership[];
}

export interface AvailableLoyaltyProgram {
  code: string;
  countryCode: string;
  id: string;
  membership: { id: string; status: "ACTIVE" | "PAUSED" | "LEFT" | "SUSPENDED" | "ENDED" } | null;
  name: string;
  requiresConsent: boolean;
  termsVersion: string;
  type: ClientLoyaltyMembership["program"]["type"];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseClientLoyaltyRuntime(payload: unknown): ClientLoyaltyRuntime {
  if (!isRecord(payload) || !Array.isArray(payload.memberships))
    throw new Error("Contrat fidélité non supporté.");
  for (const membership of payload.memberships) {
    if (
      !isRecord(membership) ||
      typeof membership.id !== "string" ||
      !isRecord(membership.program) ||
      typeof membership.program.name !== "string" ||
      !isRecord(membership.points) ||
      typeof membership.points.balance !== "string" ||
      typeof membership.points.pendingBalance !== "string" ||
      !Array.isArray(membership.history)
    )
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

async function request<T>(
  session: ClientSession,
  path: string,
  method: "GET" | "POST",
  body?: unknown,
  fetcher: typeof fetch = fetch,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json();
  if (!response.ok)
    throw new Error(
      isRecord(payload) && typeof payload.message === "string"
        ? payload.message
        : "La fidélité Mansa+ est indisponible.",
    );
  return payload as T;
}

export async function getAvailableLoyaltyPrograms(
  session: ClientSession,
  fetcher?: typeof fetch,
): Promise<AvailableLoyaltyProgram[]> {
  const payload = await request<{ programs: unknown[] }>(
    session,
    "/v1/loyalty/programs",
    "GET",
    undefined,
    fetcher,
  );
  if (
    !Array.isArray(payload.programs) ||
    payload.programs.some(
      (program) =>
        !isRecord(program) ||
        typeof program.id !== "string" ||
        typeof program.name !== "string" ||
        typeof program.requiresConsent !== "boolean" ||
        (!isRecord(program.membership) && program.membership !== null),
    )
  )
    throw new Error("Contrat des programmes de fidélité non supporté.");
  return payload.programs as unknown as AvailableLoyaltyProgram[];
}

export function joinLoyaltyProgram(
  session: ClientSession,
  programId: string,
  consented: boolean,
  fetcher?: typeof fetch,
) {
  return request(
    session,
    `/v1/loyalty/programs/${encodeURIComponent(programId)}/join`,
    "POST",
    { consented },
    fetcher,
  );
}

export function leaveLoyaltyProgram(
  session: ClientSession,
  programId: string,
  fetcher?: typeof fetch,
) {
  return request(
    session,
    `/v1/loyalty/programs/${encodeURIComponent(programId)}/leave`,
    "POST",
    undefined,
    fetcher,
  );
}
