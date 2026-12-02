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
const path = "/v1/notifications/me/preferences";
const invalidPreference = () => new Error("Les préférences reçues sont invalides. Actualisez-les.");

function parsePreference(value: unknown): ClientNotificationPreference {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw invalidPreference();
  const {
    category,
    channel,
    enabled,
    mandatory,
    quietHoursStartMinute,
    quietHoursEndMinute,
    locale,
  } = value as Record<string, unknown>;
  const validMinute = (minute: unknown): minute is number | null =>
    minute === null ||
    (typeof minute === "number" && Number.isInteger(minute) && minute >= 0 && minute < 1440);
  if (
    typeof category !== "string" ||
    !/^[A-Z][A-Z_]{0,63}$/.test(category) ||
    (channel !== "PUSH" && channel !== "SMS" && channel !== "EMAIL") ||
    typeof enabled !== "boolean" ||
    typeof mandatory !== "boolean" ||
    (mandatory && !enabled) ||
    !validMinute(quietHoursStartMinute) ||
    !validMinute(quietHoursEndMinute) ||
    (locale !== null && typeof locale !== "string")
  )
    throw invalidPreference();
  return {
    category,
    channel,
    enabled,
    mandatory,
    quietHoursStartMinute,
    quietHoursEndMinute,
    locale,
  };
}

export async function getClientNotificationPreferences(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientNotificationPreference[]> {
  const value = await request<unknown>(session, path, fetcher);
  if (!Array.isArray(value)) throw invalidPreference();
  const preferences = value.map(parsePreference);
  if (
    new Set(preferences.map(({ category, channel }) => `${category}:${channel}`)).size !==
    preferences.length
  )
    throw invalidPreference();
  return preferences;
}

export async function updateClientNotificationPreference(
  session: ClientSession,
  preference: Pick<ClientNotificationPreference, "category" | "channel" | "enabled">,
  fetcher: Fetcher = fetch,
): Promise<ClientNotificationPreference> {
  const { category, channel, enabled } = preference;
  const saved = parsePreference(
    await request<unknown>(session, path, fetcher, "PATCH", { category, channel, enabled }),
  );
  if (saved.category !== category || saved.channel !== channel || saved.enabled !== enabled)
    throw invalidPreference();
  return saved;
}
