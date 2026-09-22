import type { ClientSession } from "./client-session";

export interface ClientProject {
  id: string;
  title: string;
  category: string;
  targetAmount: string;
  currentAmount: string;
  currencyCode: string;
  priority: number | null;
  notes: string | null;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED" | "ARCHIVED";
  targetDate: string | null;
}

export interface ClientProjectPlan {
  currentAmount: string;
  estimatedDurationDays: number;
  monthlyAmount: string;
  progressPercent: number;
  remaining: string;
  scenarios: { acceleratedMonthlyAmount: string; standardMonthlyAmount: string };
  targetAmount: string;
  targetDate: string;
  weeklyAmount: string;
}

export interface ClientProjectPurchasePlan {
  availableAmount: string;
  canBuyNow: boolean;
  savingsPlan: ClientProjectPlan;
}

export interface ClientProjectHistoryEntry {
  action: string;
  fromStatus: ClientProject["status"] | null;
  toStatus: ClientProject["status"] | null;
  createdAt: string;
}

export interface ClientProjectReminder {
  id: string;
  title: string;
  scheduledAt: string;
  status: "PENDING" | "DISMISSED";
}

export interface ClientProjectChecklistItem {
  id: string;
  title: string;
  completedAt: string | null;
}

export interface ClientProjectDeadline {
  id: string;
  title: string;
  plannedAmount: string;
  currencyCode: string;
  scheduledAt: string;
  reminderAt: string | null;
  status: "PLANNED" | "COMPLETED" | "CANCELLED";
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
        : "Les projets Mansa sont indisponibles.",
    );
  return payload as T;
}

export function listClientProjects(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientProject[]>(session, "/v1/projects", "GET", undefined, fetcher);
}

export function createClientProject(
  session: ClientSession,
  input: {
    title: string;
    category: string;
    targetAmount: string;
    currencyCode: string;
    countryCode: string;
    targetDate?: string;
    priority?: number;
    notes?: string;
  },
  fetcher?: typeof fetch,
) {
  return request<ClientProject>(session, "/v1/projects", "POST", input, fetcher);
}

export function updateClientProjectStatus(
  session: ClientSession,
  projectId: string,
  status: ClientProject["status"],
  fetcher?: typeof fetch,
) {
  return request<ClientProject>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/status`,
    "POST",
    { status },
    fetcher,
  );
}

export function getClientProjectHistory(
  session: ClientSession,
  projectId: string,
  fetcher?: typeof fetch,
) {
  return request<ClientProjectHistoryEntry[]>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/history`,
    "GET",
    undefined,
    fetcher,
  );
}

export function getClientProjectReminders(
  session: ClientSession,
  projectId: string,
  fetcher?: typeof fetch,
) {
  return request<ClientProjectReminder[]>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/reminders`,
    "GET",
    undefined,
    fetcher,
  );
}

export function createClientProjectReminder(
  session: ClientSession,
  projectId: string,
  input: { title: string; scheduledAt: string },
  fetcher?: typeof fetch,
) {
  return request<ClientProjectReminder>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/reminders`,
    "POST",
    input,
    fetcher,
  );
}

export function dismissClientProjectReminder(
  session: ClientSession,
  projectId: string,
  reminderId: string,
  fetcher?: typeof fetch,
) {
  return request<ClientProjectReminder>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/reminders/${encodeURIComponent(reminderId)}/dismiss`,
    "POST",
    undefined,
    fetcher,
  );
}

export function getClientProjectChecklist(
  session: ClientSession,
  projectId: string,
  fetcher?: typeof fetch,
) {
  return request<ClientProjectChecklistItem[]>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/checklist`,
    "GET",
    undefined,
    fetcher,
  );
}

export function createClientProjectChecklistItem(
  session: ClientSession,
  projectId: string,
  title: string,
  fetcher?: typeof fetch,
) {
  return request<ClientProjectChecklistItem>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/checklist`,
    "POST",
    { title },
    fetcher,
  );
}

export function updateClientProjectChecklistItem(
  session: ClientSession,
  projectId: string,
  itemId: string,
  completed: boolean,
  fetcher?: typeof fetch,
) {
  return request<ClientProjectChecklistItem>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/checklist/${encodeURIComponent(itemId)}`,
    "POST",
    { completed },
    fetcher,
  );
}

export function getClientProjectDeadlines(
  session: ClientSession,
  projectId: string,
  fetcher?: typeof fetch,
) {
  return request<ClientProjectDeadline[]>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/deadlines`,
    "GET",
    undefined,
    fetcher,
  );
}

export function createClientProjectDeadline(
  session: ClientSession,
  projectId: string,
  input: {
    title: string;
    plannedAmount: string;
    currencyCode: string;
    scheduledAt: string;
    reminderAt?: string;
  },
  fetcher?: typeof fetch,
) {
  return request<ClientProjectDeadline>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/deadlines`,
    "POST",
    input,
    fetcher,
  );
}

export function updateClientProjectDeadline(
  session: ClientSession,
  projectId: string,
  deadlineId: string,
  status: "COMPLETED" | "CANCELLED",
  fetcher?: typeof fetch,
) {
  return request<ClientProjectDeadline>(
    session,
    `/v1/projects/${encodeURIComponent(projectId)}/deadlines/${encodeURIComponent(deadlineId)}/status`,
    "POST",
    { status },
    fetcher,
  );
}

export function calculateClientProjectPlan(
  session: ClientSession,
  input: { targetAmount: string; currentAmount: string; targetDate: string; countryCode?: string },
  fetcher?: typeof fetch,
) {
  return request<ClientProjectPlan>(session, "/v1/projects/calculator", "POST", input, fetcher);
}

export function calculateClientProjectPurchasePlan(
  session: ClientSession,
  input: { walletId: string; targetAmount: string; targetDate: string },
  fetcher?: typeof fetch,
) {
  return request<ClientProjectPurchasePlan>(
    session,
    "/v1/projects/purchase-planner",
    "POST",
    input,
    fetcher,
  );
}
