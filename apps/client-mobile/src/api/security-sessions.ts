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

export async function listSecuritySessions(session: ClientSession): Promise<ClientSecuritySession[]> {
  const response = await fetch(`${session.apiBaseUrl}/v1/identity/access/sessions`, {
    headers: headers(session),
  });
  if (!response.ok) throw new Error("Sessions impossibles à charger.");
  return (await response.json()) as ClientSecuritySession[];
}

export async function revokeSecuritySession(
  session: ClientSession,
  sessionId: string,
): Promise<{ current: boolean; id: string; revoked: true }> {
  const response = await fetch(`${session.apiBaseUrl}/v1/identity/access/sessions/${sessionId}`, {
    method: "DELETE",
    headers: headers(session),
  });
  if (!response.ok) throw new Error("Session impossible à révoquer.");
  return (await response.json()) as { current: boolean; id: string; revoked: true };
}
