import type { ClientSession } from "./client-session";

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

async function request<T>(
  session: ClientSession,
  path: string,
  fetcher: Fetcher,
  method = "GET",
  body?: unknown,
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
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les préférences de notification sont indisponibles.";
    throw new Error(message);
  }
  return payload as T;
}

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
