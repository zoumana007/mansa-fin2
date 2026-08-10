import type { PersistedAgentSession } from "./agent-session";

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
      !("agentId" in parsed) ||
      !("apiBaseUrl" in parsed) ||
      !Object.values(parsed).every((item) => typeof item === "string")
    )
      return null;
    return parsed as unknown as PersistedAgentSession;
  } catch {
    return null;
  }
}
