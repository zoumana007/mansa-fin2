import type { ClientSession } from "./client-session";
export interface ClientTransactionCategory {
  id: string;
  transactionId: string;
  category: string;
  source: "USER" | "SYSTEM_SUGGESTION";
}
export interface ClientSpendingCategoryTotal {
  category: string;
  currencyCode: string;
  amount: string;
}
export interface ClientSpendingPeriodComparison {
  currencyCode: string;
  currentAmount: string;
  previousAmount: string;
  differenceAmount: string;
  averageDailyAmount: string;
}
export interface ClientMerchantSpendingTotal {
  merchantId: string;
  merchantName: string;
  currencyCode: string;
  amount: string;
}
export interface ClientSubscriptionCandidate {
  merchantId: string;
  merchantName: string;
  currencyCode: string;
  amount: string;
  lastChargedAt: string;
  nextExpectedAt: string;
  observations: number;
  cadence: "MONTHLY";
  confidence: "LOW" | "MEDIUM" | "CONFIRMED_BY_USER";
  decision: "CONFIRMED" | null;
}
export interface ClientSubscriptionOverview {
  currencyCode: string;
  estimatedMonthlyAmount: string;
  estimatedAnnualAmount: string;
  dueIn7Days: number;
  dueIn30Days: number;
  dueIn90Days: number;
}
export interface ClientSubscriptionPriceChange {
  merchantId: string;
  merchantName: string;
  currencyCode: string;
  previousAmount: string;
  currentAmount: string;
  increaseBasisPoints: string;
  chargedAt: string;
  confidence: "MEDIUM";
  status: "POSSIBLE_INCREASE";
}
export interface ClientUnusualMerchantSpending {
  merchantId: string;
  merchantName: string;
  currencyCode: string;
  amount: string;
  typicalAmount: string;
  chargedAt: string;
  baselineObservations: number;
  increaseBasisPoints: string;
  confidence: "MEDIUM";
  reason: "AMOUNT_AT_LEAST_THREE_TIMES_TYPICAL";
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
  if (!response.ok) throw new Error("La catégorisation est indisponible.");
  return payload as T;
}
export function listClientTransactionCategories(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientTransactionCategory[]>(
    session,
    "/v1/transaction-categories",
    "GET",
    undefined,
    fetcher,
  );
}
export function setClientTransactionCategory(
  session: ClientSession,
  transactionId: string,
  category: string,
  fetcher?: typeof fetch,
) {
  return request<ClientTransactionCategory>(
    session,
    `/v1/transaction-categories/${encodeURIComponent(transactionId)}`,
    "POST",
    { category },
    fetcher,
  );
}
export function getClientSpendingSummary(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientSpendingCategoryTotal[]>(
    session,
    "/v1/transaction-categories/summary",
    "GET",
    undefined,
    fetcher,
  );
}
export function getClientSpendingPeriodComparison(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientSpendingPeriodComparison[]>(
    session,
    "/v1/transaction-categories/summary/periods",
    "GET",
    undefined,
    fetcher,
  );
}
export function getClientMerchantSpendingSummary(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientMerchantSpendingTotal[]>(
    session,
    "/v1/transaction-categories/summary/merchants",
    "GET",
    undefined,
    fetcher,
  );
}
export function getClientSubscriptionCandidates(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientSubscriptionCandidate[]>(
    session,
    "/v1/transaction-categories/summary/subscriptions",
    "GET",
    undefined,
    fetcher,
  );
}
export function getClientSubscriptionOverview(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientSubscriptionOverview[]>(
    session,
    "/v1/transaction-categories/summary/subscriptions/overview",
    "GET",
    undefined,
    fetcher,
  );
}
export function getClientSubscriptionPriceChanges(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientSubscriptionPriceChange[]>(
    session,
    "/v1/transaction-categories/summary/subscriptions/price-changes",
    "GET",
    undefined,
    fetcher,
  );
}
export function decideClientSubscriptionCandidate(
  session: ClientSession,
  merchantId: string,
  currencyCode: string,
  decision: "CONFIRMED" | "IGNORED",
  fetcher?: typeof fetch,
) {
  return request<ClientSubscriptionCandidate>(
    session,
    `/v1/transaction-categories/summary/subscriptions/${encodeURIComponent(merchantId)}/${encodeURIComponent(currencyCode)}/decision`,
    "POST",
    { decision },
    fetcher,
  );
}
export function getClientUnusualMerchantSpending(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientUnusualMerchantSpending[]>(
    session,
    "/v1/transaction-categories/summary/unusual",
    "GET",
    undefined,
    fetcher,
  );
}
