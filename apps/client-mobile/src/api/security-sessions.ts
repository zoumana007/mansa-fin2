import type { ClientSession } from "./client-session";

export interface ClientSecuritySession {
  id: string;
  current: boolean;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  device: {
    name: string | null;
    operatingSystem: string | null;
    applicationVersion: string | null;
    lastSeenAt: string;
  };
}

function headers(session: ClientSession): HeadersInit {
  return { authorization: `Bearer ${session.accessToken}` };
}

type Fetcher = typeof fetch;

async function request<T>(
  session: ClientSession,
  path: string,
  method: "GET" | "DELETE",
  fetcher: Fetcher,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method,
    headers: headers(session),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le centre de sécurité est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export async function listSecuritySessions(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientSecuritySession[]> {
  return request<ClientSecuritySession[]>(session, "/v1/identity/access/sessions", "GET", fetcher);
}

export async function revokeSecuritySession(
  session: ClientSession,
  sessionId: string,
  fetcher: Fetcher = fetch,
): Promise<{ current: boolean; id: string; revoked: true }> {
  return request(
    session,
    `/v1/identity/access/sessions/${encodeURIComponent(sessionId)}`,
    "DELETE",
    fetcher,
  );
}

export function revokeAllSecuritySessions(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<{ current: true; revoked: number }> {
  return request(session, "/v1/identity/access/sessions", "DELETE", fetcher);
}
