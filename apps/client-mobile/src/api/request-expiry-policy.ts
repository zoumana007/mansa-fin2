import type { ClientSession } from "./client-session";
import { requestPrivateAccount } from "./private-account-request";

const isDuration = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 90;

export async function getRequestExpiryPolicy(
  session: ClientSession,
  fetcher: typeof fetch = fetch,
) {
  const raw = await requestPrivateAccount<unknown>(
    session,
    "/v1/transfers/request-expiry-policy/me",
    { method: "GET", error: "Durées non confirmées par Mansa." },
    fetcher,
  );
  if (
    typeof raw !== "object" ||
    raw === null ||
    !("requestDays" in raw) ||
    !isDuration(raw.requestDays) ||
    !("shareDays" in raw) ||
    !isDuration(raw.shareDays)
  )
    throw new Error("Durées non confirmées par Mansa.");
  const reminderLimit = "reminderLimit" in raw ? raw.reminderLimit : undefined;
  const reminderCooldownHours =
    "reminderCooldownHours" in raw ? raw.reminderCooldownHours : undefined;
  const reminderPolicy =
    typeof reminderLimit === "number" &&
    Number.isInteger(reminderLimit) &&
    reminderLimit >= 0 &&
    reminderLimit <= 10 &&
    typeof reminderCooldownHours === "number" &&
    Number.isInteger(reminderCooldownHours) &&
    reminderCooldownHours >= 1 &&
    reminderCooldownHours <= 720
      ? { limit: reminderLimit, cooldownHours: reminderCooldownHours }
      : undefined;
  return {
    requestDays: raw.requestDays,
    shareDays: raw.shareDays,
    ...(reminderPolicy === undefined ? {} : { reminderPolicy }),
  };
}

export function formatRequestDuration(days: number) {
  return `${String(days)} ${days === 1 ? "jour" : "jours"}`;
}
