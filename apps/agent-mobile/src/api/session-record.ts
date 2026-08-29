import type { PersistedAgentSession } from "./agent-session";

function isMerchantSpace(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return ["id", "publicReference", "tradeName", "status", "kybStatus", "currencyCode"].every(
    (field) => typeof candidate[field] === "string",
  );
}

export function parseStoredAgentSession(value: string | null): PersistedAgentSession | null {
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
      typeof parsed.accessToken !== "string" ||
      typeof parsed.refreshToken !== "string" ||
      typeof parsed.accessTokenExpiresAt !== "string" ||
      typeof parsed.apiBaseUrl !== "string" ||
      ("agentId" in parsed && parsed.agentId !== undefined && typeof parsed.agentId !== "string") ||
      ("merchant" in parsed &&
        parsed.merchant !== undefined &&
        !isMerchantSpace(parsed.merchant)) ||
      (!("agentId" in parsed) && !("merchant" in parsed))
    )
      return null;
    return parsed as unknown as PersistedAgentSession;
  } catch {
    return null;
  }
}
