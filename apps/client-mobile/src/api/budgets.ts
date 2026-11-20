import type { ClientSession } from "./client-session";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { parseClientBudget, parseClientBudgets, parseClientBudgetUsage } from "./budgets-contract";
import type { ClientWalletContext } from "./wallet";
import type { ExactMinorAmount } from "./wallet-exact";
import { assertExactProjection } from "./wallet-exact";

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
  precisionVersion?: 2;
  exactSpentAmount?: ExactMinorAmount;
  exactRemainingAmount?: ExactMinorAmount;
  budgetId: string;
  limitAmount: string;
  spentAmount: string;
  remainingAmount: string;
  exceeded: boolean;
}
export interface ClientBudgetForecast {
  budgetId: string;
  currencyCode: string;
  calculatedAt: string;
  historicalSpentAtoms: string;
  state: "NOT_STARTED" | "ACTIVE" | "COMPLETE";
  elapsedMilliseconds: string;
  totalMilliseconds: string;
  projectedSpentAtoms: { numerator: string; denominator: string } | null;
  projectedDifferenceAtoms: { numerator: string; denominator: string } | null;
}
export interface ClientBudgetComparison {
  budgetId: string;
  currencyCode: string;
  calculatedAt: string;
  currentPeriod: ClientBudgetUsage & { start: string; end: string };
  previousPeriod: ClientBudgetUsage & { start: string; end: string };
}
export async function getBudgetAccess(session: ClientSession, fetcher?: typeof fetch) {
  const raw = await request<unknown>(session, "/v1/budgets/access", "GET", undefined, fetcher);
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Droits Budget non confirmés.");
  const v = raw as Record<string, unknown>;
  if (typeof v.canCreate !== "boolean" || typeof v.canService !== "boolean")
    throw new Error("Droits Budget non confirmés.");
  return { canCreate: v.canCreate, canService: v.canService };
}

export const budgetHistoryLabels = {
  "budget.created": "Budget créé",
  "budget.settings.changed": "Réglages modifiés",
  "budget.status.changed": "Statut modifié",
  "budget.alerts.changed": "Alertes modifiées",
  "budget.transaction.linked": "Dépense affectée",
  "budget.transaction.unlinked": "Affectation retirée",
} as const;
export interface BudgetHistoryState {
  limitAmount?: string;
  status?: ClientBudget["status"];
  scope?: ClientBudget["scope"];
  periodStart?: string;
  periodEnd?: string;
  thresholds?: number[];
  exceeded?: boolean;
  titleChanged?: boolean;
  removedProjectLinks?: number;
}
export interface BudgetHistoryItem {
  id: string;
  action: keyof typeof budgetHistoryLabels;
  occurredAt: string;
  previous: BudgetHistoryState;
  current: BudgetHistoryState;
}
function parseBudgetHistoryState(raw: unknown): BudgetHistoryState {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Historique non confirmé.");
  const value = raw as Record<string, unknown>;
  const result: BudgetHistoryState = {};
  if (value.limitAmount !== undefined) {
    if (
      typeof value.limitAmount !== "string" ||
      !/^[1-9]\d{0,18}$/.test(value.limitAmount) ||
      BigInt(value.limitAmount) > 9223372036854775807n
    )
      throw new Error("Montant historique invalide.");
    result.limitAmount = value.limitAmount;
  }
  if (value.status !== undefined) {
    if (value.status !== "ACTIVE" && value.status !== "PAUSED" && value.status !== "ARCHIVED")
      throw new Error("Statut historique invalide.");
    result.status = value.status;
  }
  if (value.scope !== undefined) {
    if (
      typeof value.scope !== "string" ||
      !["CATEGORY", "PERIOD", "MERCHANT", "GROUP", "PROJECT", "CARD", "COUNTRY"].includes(
        value.scope,
      )
    )
      throw new Error("Périmètre historique invalide.");
    result.scope = value.scope as ClientBudget["scope"];
  }
  for (const key of ["periodStart", "periodEnd"] as const)
    if (value[key] !== undefined) {
      if (!budgetSettingDate(value[key])) throw new Error("Date historique invalide.");
      result[key] = value[key];
    }
  if (value.thresholds !== undefined) {
    if (
      !Array.isArray(value.thresholds) ||
      value.thresholds.length > 100 ||
      !value.thresholds.every(
        (item) => typeof item === "number" && Number.isInteger(item) && item >= 1 && item <= 100,
      ) ||
      new Set(value.thresholds).size !== value.thresholds.length
    )
      throw new Error("Seuils historiques invalides.");
    result.thresholds = [...(value.thresholds as number[])];
  }
  for (const key of ["exceeded", "titleChanged"] as const)
    if (value[key] !== undefined) {
      if (typeof value[key] !== "boolean") throw new Error("Historique non confirmé.");
      result[key] = value[key];
    }
  if (value.removedProjectLinks !== undefined) {
    if (
      typeof value.removedProjectLinks !== "number" ||
      !Number.isSafeInteger(value.removedProjectLinks) ||
      value.removedProjectLinks < 0
    )
      throw new Error("Historique non confirmé.");
    result.removedProjectLinks = value.removedProjectLinks;
  }
  return result;
}
export async function getBudgetHistory(
  session: ClientSession,
  budget: Pick<ClientBudget, "id" | "currencyCode">,
  after?: string,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (after !== undefined && !uuid.test(after)) throw new Error("Page d’historique invalide.");
  const raw = await request<unknown>(
    session,
    `/v1/budgets/${encodeURIComponent(budget.id)}/history${after === undefined ? "" : `?after=${encodeURIComponent(after)}`}`,
    "GET",
    undefined,
    fetcher,
    timeoutMs,
  );
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Historique non confirmé.");
  const value = raw as Record<string, unknown>;
  if (
    value.budgetId !== budget.id ||
    value.currencyCode !== budget.currencyCode ||
    !budgetSettingDate(value.calculatedAt) ||
    !Array.isArray(value.items) ||
    value.items.length > 50 ||
    !(
      value.nextCursor === null ||
      (typeof value.nextCursor === "string" &&
        uuid.test(value.nextCursor) &&
        value.nextCursor !== after &&
        value.items.length === 50)
    )
  )
    throw new Error("Historique non confirmé.");
  const items: BudgetHistoryItem[] = value.items.map((rawItem: unknown) => {
    if (rawItem === null || typeof rawItem !== "object" || Array.isArray(rawItem))
      throw new Error("Événement invalide.");
    const item = rawItem as Record<string, unknown>;
    if (
      typeof item.id !== "string" ||
      !uuid.test(item.id) ||
      item.id === after ||
      typeof item.action !== "string" ||
      !Object.hasOwn(budgetHistoryLabels, item.action) ||
      !budgetSettingDate(item.occurredAt)
    )
      throw new Error("Événement invalide.");
    return {
      id: item.id,
      action: item.action as BudgetHistoryItem["action"],
      occurredAt: item.occurredAt,
      previous: parseBudgetHistoryState(item.previous),
      current: parseBudgetHistoryState(item.current),
    };
  });
  if (
    new Set(items.map((item) => item.id)).size !== items.length ||
    (value.nextCursor !== null && items.at(-1)?.id !== value.nextCursor)
  )
    throw new Error("Pagination de l’historique non confirmée.");
  return { items, nextCursor: value.nextCursor, calculatedAt: value.calculatedAt };
}

export interface BudgetAlertPreferences {
  budgetId: string;
  thresholds: number[];
  exceeded: boolean;
  revision: number;
  editable: boolean;
}
export interface BudgetSettings {
  budgetId: string;
  title: string;
  limitAmount: string;
  currencyCode: string;
  revision: number;
  editable: boolean;
  periodStart: string;
  periodEnd: string;
  walletId: string | null;
  scope: ClientBudget["scope"];
  scopeValue: string | null;
}
function budgetSettingDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}
function parseBudgetSettings(raw: unknown, budgetId: string): BudgetSettings {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Réglages du budget non confirmés.");
  const v = raw as Record<string, unknown>;
  if (
    v.budgetId !== budgetId ||
    typeof v.title !== "string" ||
    v.title.trim() === "" ||
    v.title.length > 120 ||
    typeof v.limitAmount !== "string" ||
    !/^[1-9]\d{0,18}$/.test(v.limitAmount) ||
    BigInt(v.limitAmount) > 9223372036854775807n ||
    typeof v.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(v.currencyCode) ||
    typeof v.editable !== "boolean" ||
    typeof v.revision !== "number" ||
    !Number.isInteger(v.revision) ||
    v.revision < 0 ||
    v.revision > 2147483647 ||
    !budgetSettingDate(v.periodStart) ||
    !budgetSettingDate(v.periodEnd) ||
    Date.parse(v.periodEnd) <= Date.parse(v.periodStart) ||
    !(v.walletId === null || (typeof v.walletId === "string" && v.walletId.length > 0)) ||
    typeof v.scope !== "string" ||
    !["CATEGORY", "PERIOD", "MERCHANT", "GROUP", "PROJECT", "CARD", "COUNTRY"].includes(v.scope) ||
    !(v.scopeValue === null || (typeof v.scopeValue === "string" && v.scopeValue.length <= 160))
  )
    throw new Error("Réglages du budget non confirmés. Actualisez.");
  return {
    budgetId,
    title: v.title,
    limitAmount: v.limitAmount,
    currencyCode: v.currencyCode,
    revision: v.revision,
    editable: v.editable,
    periodStart: v.periodStart,
    periodEnd: v.periodEnd,
    walletId: v.walletId,
    scope: v.scope as ClientBudget["scope"],
    scopeValue: v.scopeValue,
  };
}
export async function getBudgetSettings(
  session: ClientSession,
  budgetId: string,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  return parseBudgetSettings(
    await request(
      session,
      `/v1/budgets/${encodeURIComponent(budgetId)}/settings`,
      "GET",
      undefined,
      fetcher,
      timeoutMs,
    ),
    budgetId,
  );
}
export async function setBudgetSettings(
  session: ClientSession,
  current: BudgetSettings,
  input: {
    title: string;
    limitAmount: string;
    periodStart?: string;
    periodEnd?: string;
    scope?: Exclude<ClientBudget["scope"], "CARD" | "COUNTRY">;
    scopeValue?: string | null;
  },
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  const title = input.title.normalize("NFC").trim();
  const period =
    input.periodStart === undefined && input.periodEnd === undefined
      ? {}
      : { periodStart: input.periodStart, periodEnd: input.periodEnd };
  const expected = parseBudgetSettings(
    {
      ...current,
      title,
      limitAmount: input.limitAmount,
      ...period,
      ...(input.scope === undefined
        ? {}
        : { scope: input.scope, scopeValue: input.scopeValue?.trim() ?? null }),
    },
    current.budgetId,
  );
  if (!current.editable) throw new Error("Ce budget est en consultation uniquement.");
  const hasScope = input.scope !== undefined || input.scopeValue !== undefined;
  if (
    hasScope &&
    (input.scope === undefined ||
      (input.scope === "PERIOD"
        ? input.scopeValue !== null
        : typeof input.scopeValue !== "string" || input.scopeValue.trim() === ""))
  )
    throw new Error("Périmètre du budget invalide.");
  const next = parseBudgetSettings(
    await request(
      session,
      `/v1/budgets/${encodeURIComponent(current.budgetId)}/settings`,
      "POST",
      {
        expectedRevision: current.revision,
        title,
        limitAmount: input.limitAmount,
        ...period,
        ...(hasScope ? { scope: input.scope, scopeValue: input.scopeValue?.trim() ?? null } : {}),
      },
      fetcher,
      timeoutMs,
    ),
    current.budgetId,
  );
  if (
    next.title !== title ||
    next.limitAmount !== input.limitAmount ||
    next.currencyCode !== current.currencyCode ||
    next.revision < current.revision ||
    next.periodStart !== expected.periodStart ||
    next.periodEnd !== expected.periodEnd ||
    next.walletId !== current.walletId ||
    next.scope !== expected.scope ||
    next.scopeValue !== expected.scopeValue
  )
    throw new Error("Modification non confirmée. Actualisez le budget.");
  return next;
}
function validAlertThresholds(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length <= 100 &&
    value.every(
      (item: unknown, index: number) =>
        typeof item === "number" &&
        Number.isInteger(item) &&
        item >= 1 &&
        item <= 100 &&
        (index === 0 || item > (value[index - 1] as number)),
    )
  );
}
function parseAlertPreferences(raw: unknown, budgetId: string): BudgetAlertPreferences {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Alertes non confirmées.");
  const v = raw as Record<string, unknown>;
  if (
    v.budgetId !== budgetId ||
    !validAlertThresholds(v.thresholds) ||
    typeof v.exceeded !== "boolean" ||
    typeof v.editable !== "boolean" ||
    typeof v.revision !== "number" ||
    !Number.isInteger(v.revision) ||
    v.revision < 0 ||
    v.revision > 2147483647
  )
    throw new Error("Alertes non confirmées. Actualisez les réglages.");
  return {
    budgetId,
    thresholds: [...v.thresholds],
    exceeded: v.exceeded,
    revision: v.revision,
    editable: v.editable,
  };
}
export async function getBudgetAlertPreferences(
  session: ClientSession,
  budgetId: string,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  return parseAlertPreferences(
    await request(
      session,
      `/v1/budgets/${encodeURIComponent(budgetId)}/alerts`,
      "GET",
      undefined,
      fetcher,
      timeoutMs,
    ),
    budgetId,
  );
}
export async function setBudgetAlertPreferences(
  session: ClientSession,
  budgetId: string,
  input: { expectedRevision: number; thresholds: number[]; exceeded: boolean },
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  const thresholds = [...input.thresholds].sort((a, b) => a - b);
  if (
    !validAlertThresholds(thresholds) ||
    !Number.isInteger(input.expectedRevision) ||
    input.expectedRevision < 0 ||
    input.expectedRevision > 2147483647 ||
    typeof input.exceeded !== "boolean"
  )
    throw new Error("Réglages d’alertes invalides.");
  const confirmed = parseAlertPreferences(
    await request(
      session,
      `/v1/budgets/${encodeURIComponent(budgetId)}/alerts`,
      "POST",
      { expectedRevision: input.expectedRevision, thresholds, exceeded: input.exceeded },
      fetcher,
      timeoutMs,
    ),
    budgetId,
  );
  if (
    confirmed.revision < input.expectedRevision ||
    confirmed.exceeded !== input.exceeded ||
    JSON.stringify(confirmed.thresholds) !== JSON.stringify(thresholds)
  )
    throw new Error("Enregistrement des alertes non confirmé. Actualisez les réglages.");
  return confirmed;
}

async function request<T>(
  session: ClientSession,
  path: string,
  method: "GET" | "POST",
  body?: unknown,
  fetcher: typeof fetch = fetch,
  timeoutMs?: number,
): Promise<T> {
  const url = `${walletStatementApiBaseUrl(session)}${path}`;
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(url, {
      signal,
      redirect: "error",
      cache: "no-store",
      method,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch(() => {
      throw new Error(
        "Connexion interrompue. Le résultat peut être incertain : actualisez vos budgets avant de créer une nouvelle demande.",
      );
    });
    if (!response.ok)
      throw new Error(
        response.status === 401
          ? "Reconnectez-vous pour gérer vos budgets."
          : response.status === 403
            ? "Cette action n’est pas autorisée. Vérifiez l’activation des budgets dans Mansa Control."
            : response.status === 400 || response.status === 422
              ? "Vérifiez les informations et la période du budget."
              : response.status === 409
                ? "Le budget a changé ou la demande est incompatible. Actualisez avant de réessayer."
                : "Le résultat n’a pas pu être confirmé. Actualisez vos budgets avant de réessayer.",
      );
    try {
      return (await response.json()) as T;
    } catch {
      throw new Error("Réponse illisible. Actualisez vos budgets avant de réessayer.");
    }
  }, timeoutMs);
}

export async function listClientBudgets(
  session: ClientSession,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  return parseClientBudgets(
    await request(session, "/v1/budgets", "GET", undefined, fetcher, timeoutMs),
  );
}
export interface ClientBudgetSource {
  id: string;
  name: string;
}
export type ClientBudgetMerchant = ClientBudgetSource;
export function getClientBudgetMerchants(
  session: ClientSession,
  after?: string,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  return getClientBudgetSources(session, "merchants", after, fetcher, timeoutMs);
}
export function getClientBudgetGroups(
  session: ClientSession,
  after?: string,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  return getClientBudgetSources(session, "groups", after, fetcher, timeoutMs);
}
export function getClientBudgetProjects(
  session: ClientSession,
  after?: string,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  return getClientBudgetSources(session, "projects", after, fetcher, timeoutMs);
}
async function getClientBudgetSources(
  session: ClientSession,
  resource: "merchants" | "groups" | "projects",
  after?: string,
  fetcher?: typeof fetch,
  timeoutMs?: number,
): Promise<{ items: ClientBudgetSource[]; nextCursor: string | null }> {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (after !== undefined && !uuid.test(after))
    throw new Error("Page de sources du budget invalide.");
  const value = await request<unknown>(
    session,
    `/v1/budgets/${resource}/${encodeURIComponent(session.payerWalletId)}${after === undefined ? "" : `?after=${encodeURIComponent(after)}`}`,
    "GET",
    undefined,
    fetcher,
    timeoutMs,
  );
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Liste des sources du budget non confirmée.");
  const v = value as Record<string, unknown>;
  if (
    v.walletId !== session.payerWalletId ||
    !Array.isArray(v.items) ||
    v.items.length > 100 ||
    !(v.nextCursor === null || (typeof v.nextCursor === "string" && uuid.test(v.nextCursor)))
  )
    throw new Error("Liste des sources du budget non confirmée.");
  const seen = new Set<string>();
  const items = v.items.map((item: unknown) => {
    if (item === null || typeof item !== "object" || Array.isArray(item))
      throw new Error("Source du budget non confirmée.");
    const m = item as Record<string, unknown>;
    if (
      typeof m.id !== "string" ||
      !uuid.test(m.id) ||
      seen.has(m.id) ||
      typeof m.name !== "string" ||
      m.name.trim() === "" ||
      m.name.length > (resource === "groups" ? 80 : resource === "projects" ? 150 : 200)
    )
      throw new Error("Source du budget non confirmée.");
    seen.add(m.id);
    return { id: m.id, name: m.name };
  });
  if (
    v.nextCursor !== null &&
    (items.length !== 100 || items.at(-1)?.id !== v.nextCursor || v.nextCursor === after)
  )
    throw new Error("Pagination des sources du budget non confirmée.");
  return { items, nextCursor: v.nextCursor };
}
export interface BudgetProjectTransaction {
  transactionId: string;
  description: string;
  effectiveAt: string;
  amount: string;
  exactAmount: ExactMinorAmount;
  selected: boolean;
}
function parseExpenseItem(
  raw: unknown,
  budget: ClientBudget,
  after?: string,
): Omit<BudgetProjectTransaction, "selected"> {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Dépense invalide.");
  const item = raw as Record<string, unknown>;
  if (
    typeof item.transactionId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      item.transactionId,
    ) ||
    item.transactionId === after ||
    typeof item.description !== "string" ||
    item.description.length > 500 ||
    !budgetSettingDate(item.effectiveAt) ||
    Date.parse(item.effectiveAt) < Date.parse(budget.periodStart) ||
    Date.parse(item.effectiveAt) > Date.parse(budget.periodEnd) ||
    typeof item.amount !== "string" ||
    !/^(0|[1-9]\d{0,79})$/.test(item.amount)
  )
    throw new Error("Dépense invalide.");
  const exact = item.exactAmount as ExactMinorAmount;
  if (assertExactProjection(item.amount, exact) <= 0n) throw new Error("Dépense invalide.");
  return {
    transactionId: item.transactionId,
    description: item.description,
    effectiveAt: item.effectiveAt,
    amount: item.amount,
    exactAmount: {
      version: 1,
      unit: "MINOR_UNIT",
      numerator: exact.numerator,
      denominator: exact.denominator,
    },
  };
}
export async function getBudgetExpenses(
  session: ClientSession,
  budget: ClientBudget,
  after?: string,
  revision?: number,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (
    budget.walletId === null ||
    budget.scope === "CARD" ||
    budget.scope === "COUNTRY" ||
    (after !== undefined && (!uuid.test(after) || revision === undefined)) ||
    (revision !== undefined &&
      (!Number.isInteger(revision) || revision < 0 || revision > 2147483647))
  )
    throw new Error("Périmètre ou page invalide.");
  const query = new URLSearchParams();
  if (after !== undefined) query.set("after", after);
  if (revision !== undefined) query.set("revision", String(revision));
  const raw = await request<unknown>(
    session,
    `/v1/budgets/${encodeURIComponent(budget.id)}/expenses${query.size === 0 ? "" : `?${query.toString()}`}`,
    "GET",
    undefined,
    fetcher,
    timeoutMs,
  );
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Dépenses non confirmées.");
  const v = raw as Record<string, unknown>;
  if (
    v.budgetId !== budget.id ||
    v.walletId !== budget.walletId ||
    v.currencyCode !== budget.currencyCode ||
    v.scope !== budget.scope ||
    v.scopeValue !== budget.scopeValue ||
    v.periodStart !== budget.periodStart ||
    v.periodEnd !== budget.periodEnd ||
    typeof v.revision !== "number" ||
    !Number.isInteger(v.revision) ||
    v.revision < 0 ||
    v.revision > 2147483647 ||
    (revision !== undefined && revision !== v.revision) ||
    !budgetSettingDate(v.calculatedAt) ||
    typeof v.scannedCount !== "number" ||
    !Number.isInteger(v.scannedCount) ||
    v.scannedCount < 0 ||
    v.scannedCount > 50 ||
    !Array.isArray(v.items) ||
    v.items.length > v.scannedCount ||
    !(
      v.nextCursor === null ||
      (typeof v.nextCursor === "string" &&
        uuid.test(v.nextCursor) &&
        v.nextCursor !== after &&
        v.scannedCount === 50)
    )
  )
    throw new Error("Budget modifié ou données non confirmées. Actualisez la liste des budgets.");
  const items = v.items.map((item: unknown) => parseExpenseItem(item, budget, after));
  if (new Set(items.map((item) => item.transactionId)).size !== items.length)
    throw new Error("Dépenses dupliquées.");
  return { items, nextCursor: v.nextCursor, revision: v.revision, calculatedAt: v.calculatedAt };
}
export async function getBudgetProjectTransactions(
  session: ClientSession,
  budget: ClientBudget,
  after?: string,
  fetcher?: typeof fetch,
  timeoutMs?: number,
): Promise<{
  items: BudgetProjectTransaction[];
  nextCursor: string | null;
  editable: boolean;
  canAttach: boolean;
  canDetach: boolean;
}> {
  if (budget.scope !== "PROJECT" || budget.walletId === null)
    throw new Error("Budget projet invalide.");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (after !== undefined && !uuid.test(after)) throw new Error("Page de transactions invalide.");
  const raw = await request<unknown>(
    session,
    `/v1/budgets/${encodeURIComponent(budget.id)}/project-transactions${after === undefined ? "" : `?after=${encodeURIComponent(after)}`}`,
    "GET",
    undefined,
    fetcher,
    timeoutMs,
  );
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Transactions non confirmées.");
  const v = raw as Record<string, unknown>;
  if (
    v.budgetId !== budget.id ||
    v.walletId !== budget.walletId ||
    v.currencyCode !== budget.currencyCode ||
    typeof v.editable !== "boolean" ||
    !Array.isArray(v.items) ||
    v.items.length > 50 ||
    !(v.nextCursor === null || (typeof v.nextCursor === "string" && uuid.test(v.nextCursor)))
  )
    throw new Error("Périmètre des transactions non confirmé.");
  const seen = new Set<string>();
  const items = v.items.map((rawItem: unknown): BudgetProjectTransaction => {
    const item = parseExpenseItem(rawItem, budget, after);
    const selected = (rawItem as Record<string, unknown>).selected;
    if (seen.has(item.transactionId) || typeof selected !== "boolean")
      throw new Error("Transaction invalide.");
    seen.add(item.transactionId);
    return { ...item, selected };
  });
  if (
    v.nextCursor !== null &&
    (items.length !== 50 || items.at(-1)?.transactionId !== v.nextCursor || v.nextCursor === after)
  )
    throw new Error("Pagination des transactions invalide.");
  if (
    (v.canAttach !== undefined && typeof v.canAttach !== "boolean") ||
    (v.canDetach !== undefined && typeof v.canDetach !== "boolean") ||
    (!v.editable && (v.canAttach === true || v.canDetach === true))
  )
    throw new Error("Droits d’affectation non confirmés.");
  return {
    items,
    nextCursor: v.nextCursor,
    editable: v.editable,
    canAttach: v.canAttach === true,
    canDetach: v.canDetach === true,
  };
}
export async function setBudgetProjectTransaction(
  session: ClientSession,
  budgetId: string,
  transactionId: string,
  selected: boolean,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  if (typeof selected !== "boolean") throw new Error("Affectation invalide.");
  const raw = await request<unknown>(
    session,
    `/v1/budgets/${encodeURIComponent(budgetId)}/project-transactions/${encodeURIComponent(transactionId)}`,
    "POST",
    { selected },
    fetcher,
    timeoutMs,
  );
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Affectation non confirmée.");
  const v = raw as Record<string, unknown>;
  if (v.budgetId !== budgetId || v.transactionId !== transactionId || v.selected !== selected)
    throw new Error("Affectation non confirmée. Actualisez les transactions.");
  return { budgetId, transactionId, selected };
}
/** Prerequisite for budget creation, with the same bounded private transport. */
export async function getClientBudgetWallet(
  session: ClientSession,
  fetcher?: typeof fetch,
  timeoutMs?: number,
): Promise<ClientWalletContext> {
  const value = await request<unknown>(
    session,
    `/v1/wallets/me/${encodeURIComponent(session.payerWalletId)}`,
    "GET",
    undefined,
    fetcher,
    timeoutMs,
  );
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Le compte source du budget n’est pas confirmé.");
  const v = value as Record<string, unknown>;
  if (
    v.id !== session.payerWalletId ||
    typeof v.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(v.currencyCode) ||
    typeof v.countryCode !== "string" ||
    !/^[A-Z]{2}$/.test(v.countryCode) ||
    v.status !== "ACTIVE" ||
    typeof v.environment !== "string" ||
    !v.environment ||
    typeof v.publicReference !== "string" ||
    !v.publicReference
  )
    throw new Error("Le compte source du budget n’est pas confirmé.");
  return {
    id: session.payerWalletId,
    currencyCode: v.currencyCode,
    countryCode: v.countryCode,
    status: v.status,
    environment: v.environment,
    publicReference: v.publicReference,
  };
}
export async function getClientBudgetUsage(
  session: ClientSession,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  return parseClientBudgetUsage(
    await request(session, "/v1/budgets/usage", "GET", undefined, fetcher, timeoutMs),
  );
}
export type CreateClientBudgetInput = Omit<
  ClientBudget,
  "id" | "status" | "scopeValue" | "walletId"
> & {
  walletId: string;
  scopeValue?: string;
  countryCode?: string;
  idempotencyKey?: string;
};
export function normalizeClientBudgetInput(input: CreateClientBudgetInput) {
  // Validate/project the intent before sending. A budget remains an indicative
  // spending limit, not an instruction to debit or block funds.
  const scopeValue = input.scopeValue?.trim();
  const expected = parseClientBudget({
    ...input,
    id: "new-budget",
    status: "ACTIVE",
    scopeValue: scopeValue === undefined || scopeValue === "" ? null : scopeValue,
    title: input.title.trim(),
  });
  if (
    expected.walletId === null ||
    expected.title.length > 120 ||
    (expected.scopeValue?.length ?? 0) > 160 ||
    BigInt(expected.limitAmount) > 9223372036854775807n ||
    (expected.scope === "CATEGORY" && expected.scopeValue === null)
  )
    throw new Error("Vérifiez le wallet, la limite et le périmètre du budget.");
  const body = {
    walletId: expected.walletId,
    title: expected.title,
    scope: expected.scope,
    ...(expected.scopeValue === null ? {} : { scopeValue: expected.scopeValue }),
    currencyCode: expected.currencyCode,
    limitAmount: expected.limitAmount,
    periodStart: expected.periodStart,
    periodEnd: expected.periodEnd,
  };
  return body;
}
export async function createClientBudget(
  session: ClientSession,
  input: CreateClientBudgetInput,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  const body = normalizeClientBudgetInput(input);
  const expected = parseClientBudget({
    ...body,
    id: "new-budget",
    status: "ACTIVE",
    scopeValue: body.scopeValue ?? null,
  });
  if (
    input.idempotencyKey !== undefined &&
    (typeof input.idempotencyKey !== "string" ||
      input.idempotencyKey.length < 8 ||
      input.idempotencyKey.length > 100)
  )
    throw new Error("Clé de création du budget invalide.");
  const result = parseClientBudget(
    await request(
      session,
      "/v1/budgets",
      "POST",
      {
        ...body,
        ...(input.idempotencyKey === undefined ? {} : { idempotencyKey: input.idempotencyKey }),
      },
      fetcher,
      timeoutMs,
    ),
  );
  if (
    (input.idempotencyKey === undefined && result.status !== "ACTIVE") ||
    result.walletId !== expected.walletId ||
    result.currencyCode !== expected.currencyCode ||
    result.limitAmount !== expected.limitAmount ||
    result.scope !== expected.scope ||
    result.scopeValue !== expected.scopeValue ||
    result.title !== expected.title ||
    result.periodStart !== expected.periodStart ||
    result.periodEnd !== expected.periodEnd
  )
    throw new Error("La création du budget n’est pas confirmée. Actualisez avant de réessayer.");
  return result;
}
export async function updateClientBudgetStatus(
  session: ClientSession,
  budgetId: string,
  status: ClientBudget["status"],
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  if (!budgetId.trim() || !["ACTIVE", "PAUSED", "ARCHIVED"].includes(status))
    throw new Error("Vérifiez le budget et le statut demandé.");
  const result = parseClientBudget(
    await request(
      session,
      `/v1/budgets/${encodeURIComponent(budgetId)}/status`,
      "POST",
      { status },
      fetcher,
      timeoutMs,
    ),
  );
  if (result.id !== budgetId || result.status !== status)
    throw new Error("La mise à jour du budget n’est pas confirmée. Actualisez avant de réessayer.");
  return result;
}

function parseForecastRatio(value: unknown) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Prévision de budget non confirmée.");
  const item = value as Record<string, unknown>;
  if (
    typeof item.numerator !== "string" ||
    !/^(0|-?[1-9]\d{0,99})$/.test(item.numerator) ||
    typeof item.denominator !== "string" ||
    !/^[1-9]\d{0,15}$/.test(item.denominator)
  )
    throw new Error("Prévision de budget non confirmée.");
  return { numerator: item.numerator, denominator: item.denominator };
}
export function parseClientBudgetForecast(
  value: unknown,
  budget: ClientBudget,
): ClientBudgetForecast {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Prévision de budget non confirmée.");
  const item = value as Record<string, unknown>;
  const state = item.state;
  if (
    item.budgetId !== budget.id ||
    item.currencyCode !== budget.currencyCode ||
    typeof item.calculatedAt !== "string" ||
    Number.isNaN(Date.parse(item.calculatedAt)) ||
    typeof item.historicalSpentAtoms !== "string" ||
    !/^\d{1,100}$/.test(item.historicalSpentAtoms) ||
    !["NOT_STARTED", "ACTIVE", "COMPLETE"].includes(String(state)) ||
    typeof item.elapsedMilliseconds !== "string" ||
    !/^\d{1,16}$/.test(item.elapsedMilliseconds) ||
    typeof item.totalMilliseconds !== "string" ||
    !/^[1-9]\d{0,16}$/.test(item.totalMilliseconds) ||
    BigInt(item.elapsedMilliseconds) > BigInt(item.totalMilliseconds)
  )
    throw new Error("Prévision de budget non confirmée.");
  const spent =
    item.projectedSpentAtoms === null ? null : parseForecastRatio(item.projectedSpentAtoms);
  const difference =
    item.projectedDifferenceAtoms === null
      ? null
      : parseForecastRatio(item.projectedDifferenceAtoms);
  if ((state === "NOT_STARTED") !== (spent === null || difference === null))
    throw new Error("Prévision de budget non confirmée.");
  return {
    budgetId: budget.id,
    currencyCode: budget.currencyCode,
    calculatedAt: item.calculatedAt,
    historicalSpentAtoms: item.historicalSpentAtoms,
    state: state as ClientBudgetForecast["state"],
    elapsedMilliseconds: item.elapsedMilliseconds,
    totalMilliseconds: item.totalMilliseconds,
    projectedSpentAtoms: spent,
    projectedDifferenceAtoms: difference,
  };
}
export async function getClientBudgetForecast(
  session: ClientSession,
  budget: ClientBudget,
  fetcher?: typeof fetch,
  timeoutMs?: number,
) {
  return parseClientBudgetForecast(
    await request(
      session,
      `/v1/budgets/${encodeURIComponent(budget.id)}/forecast`,
      "GET",
      undefined,
      fetcher,
      timeoutMs,
    ),
    budget,
  );
}
export async function getClientBudgetComparison(
  session: ClientSession,
  budget: ClientBudget,
  fetcher?: typeof fetch,
  timeoutMs?: number,
): Promise<ClientBudgetComparison> {
  const raw = await request<unknown>(
    session,
    `/v1/budgets/${encodeURIComponent(budget.id)}/comparison`,
    "GET",
    undefined,
    fetcher,
    timeoutMs,
  );
  if (raw === null || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Comparaison de budget non confirmée.");
  const item = raw as Record<string, unknown>;
  const parsePeriod = (value: unknown) => {
    if (value === null || typeof value !== "object" || Array.isArray(value))
      throw new Error("Comparaison de budget non confirmée.");
    const period = value as Record<string, unknown>;
    if (
      typeof period.start !== "string" ||
      typeof period.end !== "string" ||
      Number.isNaN(Date.parse(period.start)) ||
      Number.isNaN(Date.parse(period.end)) ||
      new Date(period.end) < new Date(period.start)
    )
      throw new Error("Comparaison de budget non confirmée.");
    const [usage] = parseClientBudgetUsage([period]);
    if (usage?.budgetId !== budget.id) throw new Error("Comparaison de budget non confirmée.");
    return { ...usage, start: period.start, end: period.end };
  };
  if (
    item.budgetId !== budget.id ||
    item.currencyCode !== budget.currencyCode ||
    typeof item.calculatedAt !== "string" ||
    Number.isNaN(Date.parse(item.calculatedAt))
  )
    throw new Error("Comparaison de budget non confirmée.");
  return {
    budgetId: budget.id,
    currencyCode: budget.currencyCode,
    calculatedAt: item.calculatedAt,
    currentPeriod: parsePeriod(item.currentPeriod),
    previousPeriod: parsePeriod(item.previousPeriod),
  };
}
