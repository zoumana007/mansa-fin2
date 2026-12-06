import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";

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
  scheduledContext?: ScheduledSupportContext | null;
}

export interface ScheduledSupportContext {
  scheduleReference: string;
  scheduledAt: string;
  paused: boolean;
  result: "CONFIRMED" | "REVERSED" | "FAILED" | "UNKNOWN";
}

type Fetcher = typeof fetch;
const priorities: readonly string[] = ["LOW", "NORMAL", "HIGH", "URGENT", "CRITICAL"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new SupportRequestError(0);
  return value as Record<string, unknown>;
}

function field(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.length === 0) throw new SupportRequestError(0);
  return value;
}

function timestamp(record: Record<string, unknown>, key: string) {
  const value = field(record, key);
  if (!Number.isFinite(Date.parse(value))) throw new SupportRequestError(0);
  return value;
}

function parseTicket(value: unknown): SupportTicket {
  const record = object(value);
  const priority = field(record, "priority");
  const version = record.version;
  if (
    !priorities.includes(priority) ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    throw new SupportRequestError(0);
  return {
    id: field(record, "id"),
    publicReference: field(record, "publicReference"),
    productCode: field(record, "productCode"),
    categoryCode: field(record, "categoryCode"),
    subject: field(record, "subject"),
    description: field(record, "description"),
    status: field(record, "status"),
    priority: priority as SupportPriority,
    version,
    createdAt: timestamp(record, "createdAt"),
    updatedAt: timestamp(record, "updatedAt"),
  };
}

function parseMessage(value: unknown): SupportMessage {
  const message = object(value);
  return {
    id: field(message, "id"),
    body: field(message, "body"),
    createdAt: timestamp(message, "createdAt"),
  };
}

export class SupportRequestError extends Error {
  constructor(readonly status: number) {
    super(
      status === 409
        ? "La demande a changé. Actualisez-la avant de répondre."
        : status === 400
          ? "Vérifiez les informations saisies."
          : "Le support Mansa est momentanément indisponible.",
    );
  }
}

async function request<T>(
  session: ClientSession,
  path: string,
  init: RequestInit,
  fetcher: Fetcher,
  parse: (value: unknown) => T,
  key?: string,
): Promise<T> {
  const base = new URL(session.apiBaseUrl);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    (base.protocol !== "https:" && !(loopback && base.protocol === "http:"))
  ) {
    throw new SupportRequestError(0);
  }
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(`${base.href.replace(/\/$/, "")}${path}`, {
      ...init,
      signal,
      redirect: "error",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
        ...(key === undefined ? {} : { "idempotency-key": key }),
      },
    });
    if (!response.ok) throw new SupportRequestError(response.status);
    return parse(await response.json());
  });
}

export function listSupportTickets(session: ClientSession, fetcher: Fetcher = fetch) {
  return request(session, "/v1/support/tickets/me", {}, fetcher, (value) => {
    if (!Array.isArray(value)) throw new SupportRequestError(0);
    return value.map(parseTicket);
  });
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
    (value) => {
      const ticket = parseTicket(value);
      const { messages, scheduledContext } = object(value);
      if (ticket.id !== ticketId || !Array.isArray(messages)) throw new SupportRequestError(0);
      return {
        ...ticket,
        messages: messages.map(parseMessage),
        ...(scheduledContext === undefined
          ? {}
          : {
              scheduledContext:
                scheduledContext === null ? null : parseScheduledContext(scheduledContext),
            }),
      };
    },
  );
}

function parseScheduledContext(value: unknown): ScheduledSupportContext {
  const record = object(value);
  const scheduleReference = field(record, "scheduleReference");
  const { paused, result } = record;
  if (
    !/^str_[a-f0-9]{32}$/u.test(scheduleReference) ||
    typeof paused !== "boolean" ||
    (result !== "CONFIRMED" && result !== "REVERSED" && result !== "FAILED" && result !== "UNKNOWN")
  )
    throw new SupportRequestError(0);
  return { scheduleReference, paused, result, scheduledAt: timestamp(record, "scheduledAt") };
}

export async function openScheduledSupportTicket(
  session: ClientSession,
  runId: string,
  fetcher: Fetcher = fetch,
) {
  if (!uuid.test(runId)) throw new SupportRequestError(0);
  return request(
    session,
    `/v1/support/tickets/me/scheduled-runs/${encodeURIComponent(runId)}`,
    { method: "POST" },
    fetcher,
    (value) => {
      const record = object(value);
      const id = field(record, "id");
      const publicReference = field(record, "publicReference");
      if (!uuid.test(id) || !/^sup_[a-f0-9]{32}$/u.test(publicReference))
        throw new SupportRequestError(0);
      return { id, publicReference };
    },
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
  key?: string,
) {
  return request<SupportTicket>(
    session,
    "/v1/support/tickets/me",
    {
      method: "POST",
      body: JSON.stringify({ productCode: "mansa.client", ...input }),
    },
    fetcher,
    parseTicket,
    key,
  );
}

export function replyToSupportTicket(
  session: ClientSession,
  ticketId: string,
  input: { body: string; expectedVersion: number },
  fetcher: Fetcher = fetch,
  key?: string,
) {
  return request<SupportMessage>(
    session,
    `/v1/support/tickets/me/${encodeURIComponent(ticketId)}/messages`,
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
    parseMessage,
    key,
  );
}
