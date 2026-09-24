import type { ClientSession } from "./client-session";

export interface ClientNotification {
  id: string;
  publicReference: string;
  type: string;
  category: string;
  priority: string;
  status: string;
  title: string;
  body: string;
  expiresAt: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface ClientNotificationPage {
  items: ClientNotification[];
  nextCursor: string | null;
}

type Fetcher = typeof fetch;

async function request<T>(
  session: ClientSession,
  path: string,
  fetcher: Fetcher,
  method = "GET",
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method,
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le centre de notifications est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export function getClientNotifications(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientNotification[]> {
  return request<ClientNotification[]>(session, "/v1/notifications/me", fetcher);
}

export function getClientNotificationPage(
  session: ClientSession,
  options: { cursor?: string; limit?: number } = {},
  fetcher: Fetcher = fetch,
): Promise<ClientNotificationPage> {
  const query = new URLSearchParams();
  if (options.cursor !== undefined) query.set("cursor", options.cursor);
  if (options.limit !== undefined) query.set("limit", String(options.limit));
  const suffix = query.size === 0 ? "" : `?${query.toString()}`;
  return request<ClientNotificationPage>(session, `/v1/notifications/me/page${suffix}`, fetcher);
}

export function markClientNotificationRead(
  session: ClientSession,
  notificationId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientNotification> {
  return request<ClientNotification>(
    session,
    `/v1/notifications/me/${encodeURIComponent(notificationId)}/read`,
    fetcher,
    "POST",
  );
}

export function markAllClientNotificationsRead(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<{ updated: number }> {
  return request<{ updated: number }>(session, "/v1/notifications/me/read-all", fetcher, "POST");
}

export function archiveClientNotification(
  session: ClientSession,
  notificationId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientNotification> {
  return request<ClientNotification>(
    session,
    `/v1/notifications/me/${encodeURIComponent(notificationId)}/archive`,
    fetcher,
    "POST",
  );
}

export function notificationCategoryLabel(category: string): string {
  const labels: Record<string, string> = {
    ADMINISTRATION: "Administration",
    COMPLIANCE: "Conformité",
    INFORMATION: "Information",
    PROMOTION: "Promotion",
    REMINDER: "Rappel",
    SECURITY: "Sécurité",
    SERVICE: "Service",
    TRANSACTION: "Transaction",
  };
  return labels[category] ?? category;
}

export function notificationPriorityLabel(priority: string): string {
  const labels: Record<string, string> = {
    CRITICAL: "Critique",
    HIGH: "Haute",
    LOW: "Faible",
    NORMAL: "Normale",
  };
  return labels[priority] ?? priority;
}

export function notificationStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    CANCELLED: "Annulée",
    ARCHIVED: "Archivée",
    CREATED: "Non lue",
    EXPIRED: "Expirée",
    READ: "Lue",
  };
  return labels[status] ?? status;
}
