import type { ClientSession } from "./client-session";

export interface ClientBudget {
  id: string;
  walletId: string | null;
  title: string;
  scope: "CATEGORY" | "PERIOD" | "MERCHANT" | "CARD" | "PROJECT" | "GROUP" | "COUNTRY";
  scopeValue: string | null;
  currencyCode: string;
  limitAmount: string;
  periodStart: string;
  periodEnd: string;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
}

export interface ClientBudgetUsage {
  budgetId: string;
  limitAmount: string;
  spentAmount: string;
  remainingAmount: string;
  exceeded: boolean;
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
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les budgets sont indisponibles.",
    );
  return payload as T;
}

export function listClientBudgets(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientBudget[]>(session, "/v1/budgets", "GET", undefined, fetcher);
}
export function getClientBudgetUsage(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientBudgetUsage[]>(session, "/v1/budgets/usage", "GET", undefined, fetcher);
}
export function createClientBudget(
  session: ClientSession,
  input: Omit<ClientBudget, "id" | "status" | "scopeValue" | "walletId"> & {
    walletId: string;
    scopeValue?: string;
    countryCode?: string;
  },
  fetcher?: typeof fetch,
) {
  return request<ClientBudget>(session, "/v1/budgets", "POST", input, fetcher);
}
export function updateClientBudgetStatus(
  session: ClientSession,
  budgetId: string,
  status: ClientBudget["status"],
  fetcher?: typeof fetch,
) {
  return request<ClientBudget>(
    session,
    `/v1/budgets/${encodeURIComponent(budgetId)}/status`,
    "POST",
    { status },
    fetcher,
  );
}
