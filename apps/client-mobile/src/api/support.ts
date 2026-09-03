import type { ClientSession } from "./client-session";

export type SupportPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT" | "CRITICAL";

export interface SupportTicket {
  id: string;
  publicReference: string;
  productCode: string;
  categoryCode: string;
  subject: string;
  description: string;
  priority: SupportPriority;
  status: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  body: string;
  createdAt: string;
}

export interface SupportTicketDetail extends SupportTicket {
  messages: SupportMessage[];
}

type Fetcher = typeof fetch;

async function request<T>(
  session: ClientSession,
  path: string,
  init: RequestInit,
  fetcher: Fetcher,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(init.body === undefined ? {} : { "content-type": "application/json" }),
    },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le support Mansa est momentanément indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export function listSupportTickets(session: ClientSession, fetcher: Fetcher = fetch) {
  return request<SupportTicket[]>(session, "/v1/support/tickets/me", {}, fetcher);
}

export function getSupportTicket(
  session: ClientSession,
  ticketId: string,
  fetcher: Fetcher = fetch,
) {
  return request<SupportTicketDetail>(
    session,
    `/v1/support/tickets/me/${encodeURIComponent(ticketId)}`,
    {},
    fetcher,
  );
}

export function createSupportTicket(
  session: ClientSession,
  input: {
    categoryCode: string;
    subject: string;
    description: string;
    priority: SupportPriority;
    correlationId?: string;
  },
  fetcher: Fetcher = fetch,
) {
  return request<SupportTicket>(
    session,
    "/v1/support/tickets/me",
    {
      method: "POST",
      body: JSON.stringify({ productCode: "mansa.client", ...input }),
    },
    fetcher,
  );
}

export function replyToSupportTicket(
  session: ClientSession,
  ticketId: string,
  input: { body: string; expectedVersion: number },
  fetcher: Fetcher = fetch,
) {
  return request<SupportMessage>(
    session,
    `/v1/support/tickets/me/${encodeURIComponent(ticketId)}/messages`,
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
  );
}
