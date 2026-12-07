import type { ClientSession } from "./client-session";
import { requestNotification as request } from "./notification-request";

export function paymentRequestNotificationReference(
  notification: Pick<ClientNotification, "type" | "businessReference">,
) {
  const reference = notification.businessReference;
  return /^client\.payment_request\.(?:received|accepted|declined|cancelled)$/u.test(
    notification.type,
  ) &&
    typeof reference === "string" &&
    /^cpr_[a-f0-9]{32}$/u.test(reference)
    ? reference
    : null;
}

export interface ClientNotification {
  id: string;
  publicReference: string;
  businessReference?: string | null;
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
