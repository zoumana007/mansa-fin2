import type { MerchantSpace, PersistedAgentSession } from "./agent-session";

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

interface AgentFloatIdentity {
  agentId: string;
}

type Fetcher = typeof fetch;

export class AgentAuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function endpoint(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

async function json<T>(response: Response): Promise<T> {
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "La demande d’authentification Agent a échoué.";
    throw new AgentAuthApiError(message, response.status);
  }
  return payload as T;
}

export async function loginAgent(
  baseUrl: string,
  input: { email: string; password: string; deviceIdentifier: string },
  fetcher: Fetcher = fetch,
): Promise<PersistedAgentSession> {
  const tokens = await json<AuthTokens>(
    await fetcher(endpoint(baseUrl, "/v1/auth/login"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        device: {
          identifier: input.deviceIdentifier,
          name: "MANSA Pro",
          operatingSystem: "mobile",
          applicationVersion: "0.0.1",
        },
      }),
    }),
  );
  try {
    return await completeProSession(baseUrl, tokens, fetcher);
  } catch (error) {
    await revokeAgentTokens(baseUrl, tokens.refreshToken, fetcher).catch(() => {
      // The short-lived access token expires server-side if revocation is unavailable.
    });
    throw error;
  }
}

async function resolveSpace<T>(
  baseUrl: string,
  path: string,
  headers: HeadersInit,
  fetcher: Fetcher,
) {
  const response = await fetcher(endpoint(baseUrl, path), { headers });
  if (response.status === 403 || response.status === 404) return null;
  return json<T>(response);
}

export async function refreshAgentSession(
  session: PersistedAgentSession,
  fetcher: Fetcher = fetch,
): Promise<PersistedAgentSession> {
  const tokens = await json<AuthTokens>(
    await fetcher(endpoint(session.apiBaseUrl, "/v1/auth/refresh"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    }),
  );
  return completeProSession(session.apiBaseUrl, tokens, fetcher);
}

async function completeProSession(
  baseUrl: string,
  tokens: AuthTokens,
  fetcher: Fetcher,
): Promise<PersistedAgentSession> {
  const headers = { authorization: `Bearer ${tokens.accessToken}` };
  const [agent, merchant] = await Promise.all([
    resolveSpace<AgentFloatIdentity>(baseUrl, "/v1/agent/float", headers, fetcher),
    resolveSpace<MerchantSpace>(baseUrl, "/v1/merchants/me", headers, fetcher),
  ]);
  if (agent === null && merchant === null)
    throw new AgentAuthApiError("Aucun espace MANSA Pro autorisé n’est disponible.", 403);
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpiresAt: expiresAt(tokens.expiresIn),
    ...(agent === null ? {} : { agentId: agent.agentId }),
    ...(merchant === null ? {} : { merchant }),
    apiBaseUrl: baseUrl.replace(/\/$/, ""),
  };
}

export async function logoutAgent(
  session: PersistedAgentSession,
  fetcher: Fetcher = fetch,
): Promise<void> {
  await revokeAgentTokens(session.apiBaseUrl, session.refreshToken, fetcher);
}

async function revokeAgentTokens(
  baseUrl: string,
  refreshToken: string,
  fetcher: Fetcher,
): Promise<void> {
  const response = await fetcher(endpoint(baseUrl, "/v1/auth/logout"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok && response.status !== 401) await json<unknown>(response);
}

function expiresAt(expiresIn: number): string {
  return new Date(Date.now() + expiresIn * 1000).toISOString();
}
