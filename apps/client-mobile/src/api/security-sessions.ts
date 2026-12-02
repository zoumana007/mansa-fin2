import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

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

type Fetcher = typeof fetch;
const path = "/v1/identity/access/sessions";
const invalidResponse = () => new Error("La réponse du centre de sécurité est invalide.");

async function request(
  session: ClientSession,
  path: string,
  method: "GET" | "DELETE",
  fetcher: Fetcher,
): Promise<unknown> {
  const url = `${walletStatementApiBaseUrl(session)}${path}`;
  const authorization = `Bearer ${session.accessToken}`;
  try {
    const result = await withDocumentRequestDeadline(async (signal) => {
      const response = await fetcher(url, {
        method,
        signal,
        redirect: "error",
        cache: "no-store",
        headers: { authorization },
      });
      if (response.status === 403) return { forbidden: true } as const;
      if (!response.ok) throw new Error();
      return { forbidden: false, value: (await response.json()) as unknown } as const;
    });
    if (!result.forbidden) return result.value;
  } catch {
    throw new Error("Le centre de sécurité est indisponible. Actualisez avant de réessayer.");
  }
  throw new Error("Action non autorisée. Vérifiez votre session et l’authentification renforcée.");
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalidResponse();
  return value as Record<string, unknown>;
}

function date(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function nullableText(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function parseSession(value: unknown): ClientSecuritySession {
  const { id, current, createdAt, lastActivityAt, expiresAt, device } = record(value);
  const { name, operatingSystem, applicationVersion, lastSeenAt } = record(device);
  if (
    typeof id !== "string" ||
    id.length === 0 ||
    typeof current !== "boolean" ||
    !date(createdAt) ||
    !date(lastActivityAt) ||
    !date(expiresAt) ||
    !date(lastSeenAt) ||
    !nullableText(name) ||
    !nullableText(operatingSystem) ||
    !nullableText(applicationVersion)
  )
    throw invalidResponse();
  return {
    id,
    current,
    createdAt,
    lastActivityAt,
    expiresAt,
    device: { name, operatingSystem, applicationVersion, lastSeenAt },
  };
}

export async function listSecuritySessions(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientSecuritySession[]> {
  const payload = await request(session, path, "GET", fetcher);
  if (!Array.isArray(payload)) throw invalidResponse();
  const sessions = payload.map(parseSession);
  if (
    new Set(sessions.map(({ id }) => id)).size !== sessions.length ||
    sessions.filter(({ current }) => current).length > 1
  )
    throw invalidResponse();
  return sessions;
}

export async function revokeSecuritySession(
  session: ClientSession,
  sessionId: string,
  fetcher: Fetcher = fetch,
): Promise<{ current: boolean; id: string; revoked: true }> {
  if (sessionId === "" || sessionId === "." || sessionId === "..") throw invalidResponse();
  const { id, current, revoked } = record(
    await request(session, `${path}/${encodeURIComponent(sessionId)}`, "DELETE", fetcher),
  );
  if (id !== sessionId || typeof current !== "boolean" || revoked !== true) throw invalidResponse();
  return { id, current, revoked };
}

export async function revokeAllSecuritySessions(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<{ current: true; revoked: number }> {
  const { current, revoked } = record(await request(session, path, "DELETE", fetcher));
  if (
    current !== true ||
    typeof revoked !== "number" ||
    !Number.isSafeInteger(revoked) ||
    revoked < 0
  )
    throw invalidResponse();
  return { current, revoked };
}
