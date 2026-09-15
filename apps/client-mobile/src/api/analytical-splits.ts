import type { ClientSession } from "./client-session";

export interface AnalyticalAllocation {
  category: string;
  amount: string;
  currencyCode: string;
}

export interface AnalyticalSplitRevision {
  version: number;
  currencyCode: string;
  allocations: Array<{ category: string; amount: string }>;
}

type Fetcher = typeof fetch;

async function request<T>(session: ClientSession, path: string, init: RequestInit | undefined, fetcher: Fetcher): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${session.accessToken}`, ...(init?.headers ?? {}), "content-type": "application/json" },
  });
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error(typeof payload === "object" && payload !== null && "message" in payload ? String(payload.message) : "La répartition est indisponible.");
  return payload as T;
}

export function getAnalyticalSplit(session: ClientSession, transactionId: string, fetcher: Fetcher = fetch): Promise<AnalyticalSplitRevision | null> {
  return request(session, `/v1/transaction-category-splits/${encodeURIComponent(transactionId)}`, undefined, fetcher);
}

export function replaceAnalyticalSplit(session: ClientSession, transactionId: string, currencyCode: string, allocations: Array<{ category: string; amount: string }>, expectedVersion: number, fetcher: Fetcher = fetch): Promise<AnalyticalAllocation[]> {
  return request(session, `/v1/transaction-category-splits/${encodeURIComponent(transactionId)}`, { method: "PUT", body: JSON.stringify({ currencyCode, allocations, expectedVersion }) }, fetcher);
}
