import type { ClientSession } from "./client-session";
import { requestNotification as request } from "./notification-request";

export type NotificationChannel = "PUSH" | "SMS" | "EMAIL";

export interface ClientNotificationPreference {
  category: string;
  channel: NotificationChannel;
  enabled: boolean;
  mandatory: boolean;
  quietHoursStartMinute: number | null;
  quietHoursEndMinute: number | null;
  locale: string | null;
}

type Fetcher = typeof fetch;

export function getClientNotificationPreferences(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientNotificationPreference[]> {
  return request(session, "/v1/notifications/me/preferences", fetcher);
}

export function updateClientNotificationPreference(
  session: ClientSession,
  preference: Pick<ClientNotificationPreference, "category" | "channel" | "enabled">,
  fetcher: Fetcher = fetch,
): Promise<ClientNotificationPreference> {
  return request(session, "/v1/notifications/me/preferences", fetcher, "PATCH", preference);
}
