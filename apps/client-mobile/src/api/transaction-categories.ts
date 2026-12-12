import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";
import {
  annotationRecord,
  annotationSegment,
  annotationText,
  requestTransactionAnnotation,
} from "./transaction-annotation-request";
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
export interface ClientHomeAnalysis {
  currentStart: string;
  previousStart: string;
  end: string;
  categories: ClientSpendingCategoryTotal[];
  comparison: ClientSpendingPeriodComparison[];
  merchants: ClientMerchantSpendingTotal[];
}

export interface ClientHomeSpendingCountry {
  countryCode: string;
  currencyCode: string;
  amount: string;
  count: number;
}
export interface ClientHomeCountryPayment {
  activityKind?: "spending" | "transfers";
  entryId: string;
  merchantName: string;
  effectiveAt: string;
  currencyCode: string;
  amount: string;
}

export type HomeMapDays = 7 | 30 | 90 | 365;
export type HomeMapKind = "spending" | "transfers" | "all";
const countryMapQuery = (days: HomeMapDays) => (days === 30 ? "" : `?days=${days}`);

export async function getClientHomeCountryPayments(
  session: ClientSession,
  countryCode: string,
  fetcher?: typeof fetch,
  days: HomeMapDays = 30,
  page = 0,
  currency?: string,
  kind: HomeMapKind = "spending",
) {
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new Error("Pays invalide.");
  if (
    !Number.isInteger(page) ||
    page < 0 ||
    page > 9999 ||
    (currency !== undefined && !/^[A-Z]{3}$/.test(currency))
  )
    throw new Error("Filtres invalides.");
  const query = new URLSearchParams(countryMapQuery(days));
  if (page > 0) query.set("page", String(page));
  if (currency !== undefined) query.set("currency", currency);
  if (kind !== "spending") query.set("kind", kind);
  const search = query.toString();
  const response = await request<unknown>(
    session,
    `/v1/transaction-categories/summary/home/countries/${countryCode}/payments${search === "" ? "" : `?${search}`}`,
    "GET",
    undefined,
    fetcher,
  );
  const payments = analysisList<ClientHomeCountryPayment>(response, (row) => {
    const effectiveAt = analysisField(row, "effectiveAt", /^\d{4}-\d{2}-\d{2}T/);
    if (!Number.isFinite(Date.parse(effectiveAt))) throw new Error("Date de paiement invalide.");
    return {
      entryId: analysisField(row, "entryId", /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i),
      merchantName: analysisField(row, "merchantName", /^.{1,200}$/u),
      effectiveAt,
      currencyCode: analysisField(row, "currencyCode", /^[A-Z]{3}$/),
      amount: analysisField(row, "amount", /^[1-9]\d{0,39}$/),
      ...(row.activityKind === "spending" || row.activityKind === "transfers"
        ? { activityKind: row.activityKind }
        : {}),
    };
  });
  if (
    payments.length > 3 ||
    new Set(payments.map(({ entryId }) => entryId)).size !== payments.length
  )
    throw new Error("Liste de paiements invalide.");
  return payments;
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
  const url = `${walletStatementApiBaseUrl(session)}${path}`;
  const authorization = `Bearer ${session.accessToken}`;
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(url, {
      method,
      redirect: "error",
      cache: "no-store",
      signal,
      headers: {
        authorization,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error("La catégorisation est indisponible.");
    return (await response.json()) as T;
  });
}

function analysisRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Analyse invalide.");
  return value as Record<string, unknown>;
}

function analysisField(
  record: Record<string, unknown>,
  field: string,
  pattern = /^[\s\S]{1,200}$/u,
) {
  const value = record[field];
  if (typeof value !== "string" || !pattern.test(value)) throw new Error("Analyse invalide.");
  return value;
}

function analysisList<T>(value: unknown, parse: (row: Record<string, unknown>) => T): T[] {
  if (!Array.isArray(value)) throw new Error("Analyse invalide.");
  return value.map((item) => parse(analysisRecord(item)));
}

export function parseHomeAnalysis(value: unknown): ClientHomeAnalysis {
  const record = analysisRecord(value);
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
  const previousStart = analysisField(record, "previousStart", timestamp);
  const currentStart = analysisField(record, "currentStart", timestamp);
  const end = analysisField(record, "end", timestamp);
  const duration = 30 * 24 * 60 * 60 * 1000;
  if (
    Date.parse(end) - Date.parse(currentStart) !== duration ||
    Date.parse(currentStart) - Date.parse(previousStart) !== duration
  )
    throw new Error("Période d’analyse invalide.");
  const currency = (row: Record<string, unknown>) =>
    analysisField(row, "currencyCode", /^[A-Z]{3}$/);
  const amount = (row: Record<string, unknown>, name: string) =>
    analysisField(row, name, /^(?:0|[1-9]\d{0,39})$/);
  return {
    previousStart,
    currentStart,
    end,
    categories: analysisList(record.categories, (row) => ({
      category: analysisField(row, "category"),
      currencyCode: currency(row),
      amount: amount(row, "amount"),
    })),
    comparison: analysisList(record.comparison, (row) => {
      const currentAmount = amount(row, "currentAmount");
      const previousAmount = amount(row, "previousAmount");
      const differenceAmount = analysisField(row, "differenceAmount", /^-?(?:0|[1-9]\d{0,39})$/);
      if ((BigInt(currentAmount) - BigInt(previousAmount)).toString() !== differenceAmount)
        throw new Error("Comparaison invalide.");
      return {
        currencyCode: currency(row),
        currentAmount,
        previousAmount,
        differenceAmount,
        averageDailyAmount: amount(row, "averageDailyAmount"),
      };
    }),
    merchants: analysisList(record.merchants, (row) => ({
      merchantId: analysisField(row, "merchantId"),
      merchantName: analysisField(row, "merchantName"),
      currencyCode: currency(row),
      amount: amount(row, "amount"),
    })),
  };
}

export async function getClientHomeAnalysis(session: ClientSession, fetcher?: typeof fetch) {
  return parseHomeAnalysis(
    await request<unknown>(
      session,
      "/v1/transaction-categories/summary/home",
      "GET",
      undefined,
      fetcher,
    ),
  );
}

export async function getClientHomeSpendingCountries(
  session: ClientSession,
  fetcher?: typeof fetch,
  days: HomeMapDays = 30,
  kind: HomeMapKind = "spending",
) {
  const query = new URLSearchParams(countryMapQuery(days));
  if (kind !== "spending") query.set("kind", kind);
  const search = query.toString();
  const response = await request<unknown>(
    session,
    `/v1/transaction-categories/summary/home/countries${search === "" ? "" : `?${search}`}`,
    "GET",
    undefined,
    fetcher,
  );
  const seen = new Set<string>();
  return analysisList<ClientHomeSpendingCountry>(response, (row) => {
    const countryCode = analysisField(row, "countryCode", /^[A-Z]{2}$/);
    const currencyCode = analysisField(row, "currencyCode", /^[A-Z]{3}$/);
    const amount = analysisField(row, "amount", /^[1-9]\d{0,39}$/);
    const count = row.count;
    const key = `${countryCode}:${currencyCode}`;
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 1 || seen.has(key))
      throw new Error("Carte des paiements invalide.");
    seen.add(key);
    return { countryCode, currencyCode, amount, count };
  });
}
function parseTransactionCategory(value: unknown): ClientTransactionCategory {
  const { id, transactionId, category, source } = annotationRecord(value);
  if (
    typeof id !== "string" ||
    !id ||
    typeof transactionId !== "string" ||
    !transactionId ||
    typeof category !== "string" ||
    !category ||
    (source !== "USER" && source !== "SYSTEM_SUGGESTION")
  )
    throw new Error("Catégorie de transaction invalide.");
  return { id, transactionId, category, source };
}

export async function listClientTransactionCategories(
  session: ClientSession,
  fetcher?: typeof fetch,
) {
  const values = await requestTransactionAnnotation(
    session,
    "/v1/transaction-categories",
    "GET",
    undefined,
    fetcher,
  );
  if (!Array.isArray(values)) throw new Error("Liste de catégories invalide.");
  return values.map(parseTransactionCategory);
}
export async function setClientTransactionCategory(
  session: ClientSession,
  transactionId: string,
  category: string,
  fetcher?: typeof fetch,
) {
  const normalized = annotationText(category, 80);
  const saved = parseTransactionCategory(
    await requestTransactionAnnotation(
      session,
      `/v1/transaction-categories/${annotationSegment(transactionId)}`,
      "POST",
      { category: normalized },
      fetcher,
    ),
  );
  if (
    saved.transactionId !== transactionId ||
    saved.category !== normalized ||
    saved.source !== "USER"
  )
    throw new Error("La catégorie enregistrée ne correspond pas à la demande.");
  return saved;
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
