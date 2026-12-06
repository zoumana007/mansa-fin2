import { canAccessAdmin } from "../auth/access-policy";
import type { AdminAccessContext } from "../auth/access-policy";
import type { ControlSession as SupportSession } from "../auth/control-session";
export type { ControlSession as SupportSession } from "../auth/control-session";

export interface OperatorTicket {
  id: string;
  publicReference: string;
  subject: string;
  status: string;
  priority: string;
  countryCode: string;
  environment: string;
  productCode: string;
  version: number;
}

export interface OperatorMessage {
  id: string;
  authorUserId: string;
  body: string;
  createdAt: string;
}

export interface OperatorConversation extends OperatorTicket {
  messages: OperatorMessage[];
  scheduledContext?: {
    scheduleReference: string;
    scheduledAt: string;
    paused: boolean;
    transferReference: string | null;
    result: "CONFIRMED" | "REVERSED" | "FAILED" | "UNKNOWN";
  } | null;
}

export function canReadSupport(access: AdminAccessContext): boolean {
  return canAccessAdmin(access) && access.permissions.has("support.operator.read");
}

export function canReplySupport(access: AdminAccessContext): boolean {
  return canAccessAdmin(access) && access.permissions.has("support.operator.reply");
}

async function request<T>(
  session: SupportSession,
  path: string,
  init: RequestInit,
  fetcher: typeof fetch,
): Promise<T> {
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/support/tickets/operations${path}`,
    {
      ...init,
      cache: "no-store",
      redirect: "error",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
    },
  );
  if (!response.ok) {
    if (response.status === 409)
      throw new Error("Le ticket a changé ou est fermé. Actualisez-le avant de répondre.");
    throw new Error("La demande de support ne peut pas être traitée.");
  }
  return (await response.json()) as T;
}

export async function listOperatorTickets(
  session: SupportSession,
  fetcher: typeof fetch = fetch,
  reference?: string,
) {
  if (!canReadSupport(session.access)) throw new Error("Consultation support non autorisée.");
  if (reference !== undefined && !/^(?:sup|str)_[a-f0-9]{32}$/u.test(reference))
    throw new Error("Saisissez une référence de dossier ou de programmation valide.");
  return request<OperatorTicket[]>(
    session,
    reference === undefined ? "" : `?reference=${encodeURIComponent(reference)}`,
    {},
    fetcher,
  );
}

export async function getOperatorTicket(
  session: SupportSession,
  id: string,
  fetcher: typeof fetch = fetch,
) {
  if (!canReadSupport(session.access)) throw new Error("Consultation support non autorisée.");
  return request<OperatorConversation>(session, `/${encodeURIComponent(id)}`, {}, fetcher);
}

export async function replyOperatorTicket(
  session: SupportSession,
  id: string,
  input: { body: string; expectedVersion: number },
  fetcher: typeof fetch = fetch,
) {
  if (!canReplySupport(session.access)) throw new Error("Réponse support non autorisée.");
  const body = input.body.trim();
  if (
    body.length === 0 ||
    Array.from(body).length > 2000 ||
    !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion < 1
  ) {
    throw new Error("Réponse ou version du ticket invalide.");
  }
  return request<OperatorMessage>(
    session,
    `/${encodeURIComponent(id)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ body, expectedVersion: input.expectedVersion }),
    },
    fetcher,
  );
}
