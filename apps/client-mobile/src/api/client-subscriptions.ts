import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";

export type ClientSubscriptionFrequency = "MONTHLY" | "ANNUAL" | "CUSTOM_DAYS";
export const subscriptionReminderDays: readonly number[] = [0, 1, 3, 7, 14, 30];

export interface ClientSubscription {
  id: string;
  displayName: string;
  currencyCode: string;
  amount: string;
  frequency: ClientSubscriptionFrequency;
  customFrequencyDays: number | null;
  nextBillingAt: string | null;
  trialEndsAt?: string | null;
  reminderLeadDays?: number | null;
  category?: string | null;
  status: "DETECTED" | "ACTIVE" | "PAUSED" | "UNKNOWN" | "ARCHIVED";
  isEssential: boolean;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

type Fetcher = typeof fetch;

export class SubscriptionAccessError extends Error {}

export interface ClientSubscriptionBudget {
  currencyCode: string;
  monthlyLimit: string;
  warningPercent: number;
  enabled: boolean;
}

function parseSubscriptionBudget(raw: unknown): ClientSubscriptionBudget {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Budget d’abonnements non confirmé.");
  const { currencyCode, monthlyLimit, warningPercent, enabled } = raw as Record<string, unknown>;
  if (
    typeof currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(currencyCode) ||
    typeof monthlyLimit !== "string" ||
    !/^[1-9]\d{0,18}$/.test(monthlyLimit) ||
    BigInt(monthlyLimit) > 9223372036854775807n ||
    typeof warningPercent !== "number" ||
    !Number.isInteger(warningPercent) ||
    warningPercent < 1 ||
    warningPercent > 100 ||
    typeof enabled !== "boolean"
  )
    throw new Error("Budget d’abonnements non confirmé.");
  return { currencyCode, monthlyLimit, warningPercent, enabled };
}

export async function listSubscriptionBudgets(session: ClientSession, fetcher?: Fetcher) {
  const entries = await request<unknown>(
    session,
    "/v1/client-subscriptions/budgets",
    "GET",
    undefined,
    fetcher,
  );
  if (!Array.isArray(entries)) throw new Error("Budgets d’abonnements indisponibles.");
  return entries.map(parseSubscriptionBudget);
}

export async function saveSubscriptionBudget(
  session: ClientSession,
  input: ClientSubscriptionBudget,
  fetcher?: Fetcher,
) {
  const budget = parseSubscriptionBudget(
    await request<unknown>(session, "/v1/client-subscriptions/budgets", "POST", input, fetcher),
  );
  if (
    budget.currencyCode !== input.currencyCode ||
    budget.monthlyLimit !== input.monthlyLimit ||
    budget.warningPercent !== input.warningPercent ||
    budget.enabled !== input.enabled
  )
    throw new Error("Enregistrement du budget non confirmé.");
  return budget;
}

export async function listSubscriptionPriceChanges(
  session: ClientSession,
  subscriptionId: string,
  fetcher?: Fetcher,
) {
  const rows = await request<unknown>(
    session,
    `/v1/client-subscriptions/${encodeURIComponent(subscriptionId)}/price-history`,
    "GET",
    undefined,
    fetcher,
  );
  if (!Array.isArray(rows) || rows.length > 50) throw new Error("Historique non confirmé.");
  return rows.map((row: unknown) => {
    if (row === null || typeof row !== "object" || Array.isArray(row))
      throw new Error("Historique non confirmé.");
    const entry = row as Record<string, unknown>;
    const { id, amount, currencyCode, previousAmount, previousCurrency, changedAt } = entry;
    if (
      entry.subscriptionId !== subscriptionId ||
      typeof id !== "string" ||
      typeof amount !== "string" ||
      !/^[1-9]\d{0,18}$/.test(amount) ||
      typeof previousAmount !== "string" ||
      !/^[1-9]\d{0,18}$/.test(previousAmount) ||
      typeof currencyCode !== "string" ||
      !/^[A-Z]{3}$/.test(currencyCode) ||
      typeof previousCurrency !== "string" ||
      !/^[A-Z]{3}$/.test(previousCurrency) ||
      typeof changedAt !== "string" ||
      !Number.isFinite(Date.parse(changedAt))
    )
      throw new Error("Historique non confirmé.");
    return { id, amount, currencyCode, previousAmount, previousCurrency, changedAt };
  });
}

function parseSubscription(value: unknown): ClientSubscription {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Abonnement personnel non confirmé.");
  }
  const item = value as Record<string, unknown>;
  const frequencies = ["MONTHLY", "ANNUAL", "CUSTOM_DAYS"] as const;
  const statuses = ["DETECTED", "ACTIVE", "PAUSED", "UNKNOWN", "ARCHIVED"] as const;
  if (
    typeof item.id !== "string" ||
    typeof item.displayName !== "string" ||
    item.displayName.length === 0 ||
    typeof item.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(item.currencyCode) ||
    typeof item.amount !== "string" ||
    !/^[1-9]\d*$/.test(item.amount) ||
    typeof item.frequency !== "string" ||
    !frequencies.includes(item.frequency as ClientSubscriptionFrequency) ||
    !(
      item.customFrequencyDays === null ||
      (typeof item.customFrequencyDays === "number" &&
        Number.isInteger(item.customFrequencyDays) &&
        item.customFrequencyDays > 0)
    ) ||
    !(
      item.nextBillingAt === null ||
      (typeof item.nextBillingAt === "string" &&
        !Number.isNaN(new Date(item.nextBillingAt).getTime()))
    ) ||
    typeof item.status !== "string" ||
    !(
      item.category == null ||
      (typeof item.category === "string" && item.category.length > 0 && item.category.length <= 80)
    ) ||
    !(
      item.reminderLeadDays == null ||
      (typeof item.reminderLeadDays === "number" &&
        subscriptionReminderDays.includes(item.reminderLeadDays))
    ) ||
    !(
      item.trialEndsAt == null ||
      (typeof item.trialEndsAt === "string" && Number.isFinite(Date.parse(item.trialEndsAt)))
    ) ||
    !statuses.includes(item.status as ClientSubscription["status"]) ||
    typeof item.isEssential !== "boolean" ||
    !(item.note === null || typeof item.note === "string") ||
    typeof item.createdAt !== "string" ||
    typeof item.updatedAt !== "string"
  ) {
    throw new Error("Abonnement personnel non confirmé.");
  }
  return {
    id: item.id,
    displayName: item.displayName,
    currencyCode: item.currencyCode,
    amount: item.amount,
    frequency: item.frequency as ClientSubscriptionFrequency,
    customFrequencyDays: item.customFrequencyDays,
    nextBillingAt: item.nextBillingAt,
    ...(item.trialEndsAt === undefined ? {} : { trialEndsAt: item.trialEndsAt }),
    ...(item.reminderLeadDays === undefined ? {} : { reminderLeadDays: item.reminderLeadDays }),
    ...(item.category === undefined ? {} : { category: item.category }),
    status: item.status as ClientSubscription["status"],
    isEssential: item.isEssential,
    note: item.note,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

async function request<T>(
  session: ClientSession,
  path: string,
  method: "GET" | "POST",
  body?: unknown,
  fetcher: Fetcher = fetch,
  timeoutMs?: number,
): Promise<T> {
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
      method,
      signal,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch(() => {
      throw new Error("Connexion interrompue. Actualisez vos abonnements avant de réessayer.");
    });
    if (response.status === 401 || response.status === 403) {
      throw new SubscriptionAccessError(
        response.status === 401
          ? "Reconnectez-vous pour gérer vos abonnements."
          : "Accès aux abonnements refusé.",
      );
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error("Réponse illisible. Actualisez vos abonnements avant de réessayer.");
    }
    if (!response.ok) {
      throw new Error(
        response.status === 409
          ? "Cet abonnement a changé. Actualisez la liste avant de réessayer."
          : "La demande n’a pas pu être confirmée. Actualisez la liste avant de réessayer.",
      );
    }
    return payload as T;
  }, timeoutMs);
}

export async function listClientSubscriptions(
  session: ClientSession,
  fetcher?: Fetcher,
  timeoutMs?: number,
) {
  const value = await request<unknown>(
    session,
    "/v1/client-subscriptions",
    "GET",
    undefined,
    fetcher,
    timeoutMs,
  );
  if (!Array.isArray(value) || value.length > 200)
    throw new Error("Liste d’abonnements non confirmée.");
  return value.map(parseSubscription);
}

export async function listAllClientSubscriptionPages(session: ClientSession, fetcher?: Fetcher) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const items: ClientSubscription[] = [];
  let after = "";
  for (;;) {
    const page = await request<unknown>(
      session,
      `/v1/client-subscriptions/page${after === "" ? "" : `?after=${encodeURIComponent(after)}`}`,
      "GET",
      undefined,
      fetcher,
    );
    if (
      !page ||
      typeof page !== "object" ||
      !("items" in page) ||
      !("nextCursor" in page) ||
      !Array.isArray(page.items) ||
      page.items.length > 100
    )
      throw new Error("Page d’abonnements non confirmée.");
    const entries = page.items.map(parseSubscription);
    for (const item of entries) {
      if (!uuid.test(item.id) || item.id <= after || item.status === "ARCHIVED")
        throw new Error("Ordre des abonnements non confirmé.");
      items.push(item);
      after = item.id;
    }
    if (page.nextCursor === null) break;
    if (entries.length !== 100 || page.nextCursor !== after)
      throw new Error("Suite de la liste d’abonnements non confirmée.");
  }
  return items.sort((left, right) => {
    const leftDate = left.nextBillingAt === null ? Infinity : Date.parse(left.nextBillingAt);
    const rightDate = right.nextBillingAt === null ? Infinity : Date.parse(right.nextBillingAt);
    if (leftDate !== rightDate) return leftDate - rightDate;
    return Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
  });
}

export async function createClientSubscription(
  session: ClientSession,
  input: {
    displayName: string;
    currencyCode: string;
    amount: string;
    frequency: ClientSubscriptionFrequency;
    customFrequencyDays?: number;
    nextBillingAt?: string;
    trialEndsAt?: string | null;
    reminderLeadDays?: number | null;
    category?: string | null;
    note?: string;
    isEssential?: boolean;
    requestKey?: string;
  },
  fetcher?: Fetcher,
) {
  return parseSubscription(
    await request<unknown>(session, "/v1/client-subscriptions", "POST", input, fetcher),
  );
}

export async function replaceClientSubscription(
  session: ClientSession,
  subscriptionId: string,
  input: {
    displayName: string;
    currencyCode: string;
    amount: string;
    frequency: ClientSubscriptionFrequency;
    customFrequencyDays?: number;
    nextBillingAt?: string;
    trialEndsAt?: string | null;
    reminderLeadDays?: number | null;
    category?: string | null;
    note?: string;
    isEssential?: boolean;
  },
  fetcher?: Fetcher,
) {
  return parseSubscription(
    await request<unknown>(
      session,
      `/v1/client-subscriptions/${encodeURIComponent(subscriptionId)}`,
      "POST",
      input,
      fetcher,
    ),
  );
}

export async function archiveClientSubscription(
  session: ClientSession,
  subscriptionId: string,
  fetcher?: Fetcher,
) {
  await request<unknown>(
    session,
    `/v1/client-subscriptions/${encodeURIComponent(subscriptionId)}/archive`,
    "POST",
    undefined,
    fetcher,
  );
}

export async function updateClientSubscriptionStatus(
  session: ClientSession,
  subscriptionId: string,
  status: "ACTIVE" | "PAUSED",
  fetcher?: Fetcher,
) {
  await request<unknown>(
    session,
    `/v1/client-subscriptions/${encodeURIComponent(subscriptionId)}/status`,
    "POST",
    { status },
    fetcher,
  );
}

/** Adds a private reference only; it never changes the selected transaction. */
export async function linkClientSubscriptionTransaction(
  session: ClientSession,
  subscriptionId: string,
  transactionId: string,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `/v1/client-subscriptions/${encodeURIComponent(subscriptionId)}/transactions/${encodeURIComponent(transactionId)}`,
    "POST",
    undefined,
    fetcher,
  );
}

export interface ClientSubscriptionTransactionLink {
  id: string;
  transactionId: string;
  createdAt: string;
  transaction: { description: string; currencyCode: string; effectiveAt: string };
}

export async function listClientSubscriptionTransactions(
  session: ClientSession,
  subscriptionId: string,
  fetcher?: Fetcher,
) {
  const result = await request<unknown>(
    session,
    `/v1/client-subscriptions/${encodeURIComponent(subscriptionId)}/transactions`,
    "GET",
    undefined,
    fetcher,
  );
  if (!Array.isArray(result)) throw new Error("Liens de transaction non confirmés.");
  return result.map((entry: unknown): ClientSubscriptionTransactionLink => {
    if (
      typeof entry !== "object" ||
      entry === null ||
      !("id" in entry) ||
      typeof entry.id !== "string" ||
      !("transactionId" in entry) ||
      typeof entry.transactionId !== "string" ||
      !("createdAt" in entry) ||
      typeof entry.createdAt !== "string" ||
      !("transaction" in entry) ||
      typeof entry.transaction !== "object" ||
      entry.transaction === null ||
      !("description" in entry.transaction) ||
      typeof entry.transaction.description !== "string" ||
      !("currencyCode" in entry.transaction) ||
      typeof entry.transaction.currencyCode !== "string" ||
      !("effectiveAt" in entry.transaction) ||
      typeof entry.transaction.effectiveAt !== "string"
    )
      throw new Error("Liens de transaction non confirmés.");
    return {
      id: entry.id,
      transactionId: entry.transactionId,
      createdAt: entry.createdAt,
      transaction: {
        description: entry.transaction.description,
        currencyCode: entry.transaction.currencyCode,
        effectiveAt: entry.transaction.effectiveAt,
      },
    };
  });
}

export async function unlinkClientSubscriptionTransaction(
  session: ClientSession,
  subscriptionId: string,
  transactionId: string,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `/v1/client-subscriptions/${encodeURIComponent(subscriptionId)}/transactions/${encodeURIComponent(transactionId)}/unlink`,
    "POST",
    undefined,
    fetcher,
  );
}
