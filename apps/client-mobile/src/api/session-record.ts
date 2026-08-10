import type { PersistedClientSession } from "./client-session";

export function parseStoredSession(value: string | null): PersistedClientSession | null {
  if (value === null) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("accessToken" in parsed) ||
      !("refreshToken" in parsed) ||
      !("accessTokenExpiresAt" in parsed) ||
      !("apiBaseUrl" in parsed) ||
      !("payerWalletId" in parsed) ||
      !Object.values(parsed).every((item) => typeof item === "string")
    )
      return null;
    return parsed as unknown as PersistedClientSession;
  } catch {
    return null;
  }
}
