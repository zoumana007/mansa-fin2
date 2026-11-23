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
      typeof parsed.accessToken !== "string" ||
      parsed.accessToken.length === 0 ||
      typeof parsed.refreshToken !== "string" ||
      parsed.refreshToken.length === 0 ||
      typeof parsed.accessTokenExpiresAt !== "string" ||
      !Number.isFinite(Date.parse(parsed.accessTokenExpiresAt)) ||
      typeof parsed.apiBaseUrl !== "string" ||
      parsed.apiBaseUrl.length === 0 ||
      typeof parsed.payerWalletId !== "string" ||
      parsed.payerWalletId.length === 0
    )
      return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      accessTokenExpiresAt: parsed.accessTokenExpiresAt,
      apiBaseUrl: parsed.apiBaseUrl,
      payerWalletId: parsed.payerWalletId,
    };
  } catch {
    return null;
  }
}
