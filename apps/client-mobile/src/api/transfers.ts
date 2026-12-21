import type { ClientSession } from "./client-session";
import type { PendingMansaTransfer } from "./pending-transfer-record";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

export interface ClientTransfer {
  id: string;
  publicReference: string;
  status: string;
  senderWalletId: string;
  lastTransferAt: string | null;
  availableTransferMethods: string[];
  recipientHandle: string;
  amount: string;
  currencyCode: string;
  message: string | null;
  completedAt: string | null;
  createdAt: string;
  receiptId?: string;
  receiptReference?: string;
}

export interface ClientTransferReceipt {
  id: string;
  reference: string;
  transferReference: string;
  transferStatus: string;
  completedAt: string | null;
  message: string | null;
  senderMasked: string;
  recipientMasked: string;
  recipientHandle: string | null;
  amount: string;
  feeAmount: string;
  taxAmount: string;
  totalAmount: string;
  currencyCode: string;
  countryCode: string;
  status: string;
  issuedAt: string;
  verificationPayload: string;
  supportReference: string;
}

export interface MansaTransferQuote {
  senderWallet: { id: string; publicReference: string; availableBalance: string };
  recipient: {
    mansaIdentifier: string;
    username: string;
    firstName: string;
    lastNameMasked: string;
    verified: boolean;
    verificationLevel: string;
  };
  amount: string;
  feeAmount: string;
  taxAmount?: string;
  pricingRuleId: string;
  pricingRuleVersion: number;
  totalDebit: string;
  currencyCode: string;
  countryCode: string;
  environment: string;
  estimatedCompletion: string;
  limitDecision: "ALLOW" | "REJECT" | "UNDER_REVIEW";
  limitRuleId: string | null;
  limitRuleVersion: number | null;
  canProceed: boolean;
}

export interface ClientPaymentRequestConfirmation {
  paymentReference: string;
  amount: string;
  feesAndTaxes: string;
  totalDebit: string;
  currencyCode: string;
  completedAt: string;
}

export interface ClientPaymentRequest {
  id: string;
  publicReference: string;
  recipientHandle: string | null;
  amount: string | null;
  currencyCode: string;
  reason: string | null;
  reference: string | null;
  expiresAt: string;
  status: string;
  createdAt: string;
  audience?: "SENT" | "RECEIVED";
  canDecline?: boolean;
  requester?: { firstName: string; mansaIdentifier: string } | null;
  confirmation?: ClientPaymentRequestConfirmation | null;
  receipt?: {
    id: string;
    reference: string;
    operationReference: string;
    amount: string;
    currencyCode: string;
  } | null;
}
export interface ClientPaymentRequestQuote {
  publicReference: string;
  amount: string;
  feeAmount: string;
  taxAmount: string;
  totalDebit: string;
  currencyCode: string;
  pricingRuleId: string;
}
export interface ClientBeneficiary {
  id: string;
  nickname: string | null;
  isFavorite: boolean;
  status: string;
  lastTransferAt: string | null;
  availableTransferMethods: string[];
  recipient: { profile: { firstName: string; mansaIdentifier: string; username: string } | null };
}
export interface ScheduledTransfer {
  publicReference: string;
  recipientHandle: string;
  amount: string;
  currencyCode: string;
  frequency: "ONCE" | "WEEKLY" | "MONTHLY" | "CUSTOM_DAYS";
  nextExecutionAt: string;
  status: string;
  completedOccurrences: number;
}
export interface ScheduledTransferRun {
  id: string;
  scheduledAt: string;
  completedAt: string | null;
  status: "PROCESSING" | "COMPLETED" | "FAILED" | "UNDER_REVIEW" | "UNCONFIRMED" | "REVERSED";
  retryPending?: boolean;
  supportTicketId?: string | null;
  transferReference: string | null;
}

type Fetcher = typeof fetch;

export class TransferApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(message);
  }
}

async function request<T>(
  session: ClientSession,
  path: string,
  fetcher: Fetcher,
  options?: { body: unknown; method: "POST" | "PATCH"; idempotencyKey?: string },
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method: options?.method ?? "GET",
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(options?.idempotencyKey === undefined
        ? {}
        : { "Idempotency-Key": options.idempotencyKey }),
      ...(options === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(options === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le service de transfert est indisponible.";
    const code =
      typeof payload === "object" &&
      payload !== null &&
      "code" in payload &&
      typeof payload.code === "string"
        ? payload.code
        : undefined;
    throw new TransferApiError(message, response.status, code);
  }
  return payload as T;
}

export function getClientTransfers(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer[]> {
  return requestPrivateTransfer(session, "/v1/transfers/me", fetcher);
}

export function getClientTransfer(
  session: ClientSession,
  transferId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer> {
  return requestPrivateTransfer(
    session,
    `/v1/transfers/me/${encodeURIComponent(transferId)}`,
    fetcher,
  );
}

export function getClientTransferReceipts(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientTransferReceipt[]> {
  return requestPrivateTransfer(session, "/v1/transfers/me/receipts", fetcher);
}

export function getClientTransferReceipt(
  session: ClientSession,
  receiptId: string,
  fetcher: Fetcher = fetch,
) {
  return requestPrivateTransfer<ClientTransferReceipt>(
    session,
    `/v1/transfers/me/receipts/${encodeURIComponent(receiptId)}`,
    fetcher,
  );
}
export function getScheduledTransfers(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ScheduledTransfer[]> {
  return requestPrivateTransfer(session, "/v1/transfers/scheduled/me", fetcher);
}
export async function getScheduledTransferRuns(
  session: ClientSession,
  reference: string,
  cursor?: string,
  fetcher: Fetcher = fetch,
): Promise<{ items: ScheduledTransferRun[]; nextCursor: string | null }> {
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if (!/^str_[a-f0-9]{32}$/.test(reference) || (cursor !== undefined && !uuid.test(cursor)))
    throw new Error("Référence de programmation invalide.");
  const raw = await requestPrivateTransfer(
    session,
    `/v1/transfers/scheduled/${reference}/runs${cursor === undefined ? "" : `?cursor=${encodeURIComponent(cursor)}`}`,
    fetcher,
  );
  const invalid = "L’historique de cette programmation n’a pas été confirmé.";
  if (
    typeof raw !== "object" ||
    raw === null ||
    !("scheduleReference" in raw) ||
    raw.scheduleReference !== reference ||
    !("items" in raw) ||
    !Array.isArray(raw.items) ||
    !("nextCursor" in raw)
  )
    throw new Error(invalid);
  const entries: unknown[] = raw.items;
  const items = entries.map((entry): ScheduledTransferRun => {
    if (typeof entry !== "object" || entry === null) throw new Error(invalid);
    const {
      id,
      scheduledAt,
      completedAt,
      status,
      transferReference,
      retryPending,
      supportTicketId,
    } = entry as Record<string, unknown>;
    if (
      typeof id !== "string" ||
      !uuid.test(id) ||
      typeof scheduledAt !== "string" ||
      !Number.isFinite(Date.parse(scheduledAt)) ||
      (completedAt !== null &&
        (typeof completedAt !== "string" || !Number.isFinite(Date.parse(completedAt)))) ||
      (status !== "PROCESSING" &&
        status !== "COMPLETED" &&
        status !== "FAILED" &&
        status !== "UNDER_REVIEW" &&
        status !== "UNCONFIRMED" &&
        status !== "REVERSED") ||
      (retryPending !== undefined &&
        (typeof retryPending !== "boolean" || (retryPending && status !== "UNCONFIRMED"))) ||
      (supportTicketId !== undefined &&
        supportTicketId !== null &&
        (typeof supportTicketId !== "string" || !uuid.test(supportTicketId))) ||
      (transferReference !== null &&
        (typeof transferReference !== "string" || !/^trf_[a-f0-9]{32}$/.test(transferReference))) ||
      ((status === "COMPLETED" || status === "REVERSED") && transferReference === null)
    )
      throw new Error(invalid);
    return {
      id,
      scheduledAt,
      completedAt,
      status,
      transferReference,
      ...(retryPending === undefined ? {} : { retryPending }),
      ...(supportTicketId === undefined ? {} : { supportTicketId }),
    };
  });
  const nextCursor = raw.nextCursor;
  if (
    new Set(items.map((item) => item.id)).size !== items.length ||
    items.some((item) => item.id === cursor) ||
    (nextCursor !== null && (typeof nextCursor !== "string" || nextCursor !== items.at(-1)?.id))
  )
    throw new Error(invalid);
  return { items, nextCursor };
}
export function createScheduledTransfer(
  session: ClientSession,
  input: {
    senderWalletId: string;
    recipientHandle: string;
    amount: string;
    currencyCode: string;
    countryCode: string;
    environment: string;
    idempotencyKey: string;
    frequency: ScheduledTransfer["frequency"];
    firstExecutionAt: string;
    intervalDays?: number;
    endsAt?: string;
    maxOccurrences?: number;
    message?: string;
  },
  fetcher: Fetcher = fetch,
): Promise<ScheduledTransfer> {
  return requestPrivateTransfer(session, "/v1/transfers/scheduled", fetcher, {
    method: "POST",
    body: input,
  });
}
export async function transitionScheduledTransfer(
  session: ClientSession,
  publicReference: string,
  action: "pause" | "resume" | "cancel",
  fetcher: Fetcher = fetch,
): Promise<ScheduledTransfer> {
  const updated = await requestPrivateTransfer<ScheduledTransfer | null>(
    session,
    `/v1/transfers/scheduled/${encodeURIComponent(publicReference)}/${action}`,
    fetcher,
    { method: "POST", body: {} },
  );
  const expected = { pause: "PAUSED", resume: "ACTIVE", cancel: "CANCELLED" }[action];
  if (updated?.publicReference !== publicReference || updated.status !== expected)
    throw new Error("Le statut de cette programmation n’a pas été confirmé.");
  return updated;
}

export interface ExpenseShare {
  publicReference: string;
  sourceTransactionId: string | null;
  expenseGroupId?: string | null;
  totalAmount: string;
  currencyCode: string;
  description: string | null;
  status: string;
  collectionExpiresAt?: string | null;
  participants: {
    id: string;
    participantRef: string;
    amount: string;
    status: string;
    userId: string | null;
    reminderCount: number;
    paymentRequestPublicReference?: string | null;
    lastRemindedAt: string | null;
  }[];
}
export interface ExpenseGroup {
  publicReference: string;
  name: string;
  description: string | null;
  countryCode: string;
  environment: string;
  members: { role: "OWNER" | "MEMBER"; firstName: string; mansaIdentifier: string | null }[];
}
function parseExpenseShare(value: unknown): ExpenseShare {
  const invalid = "Le partage de dépense est invalide.";
  if (typeof value !== "object" || value === null) throw new Error(invalid);
  const item = value as Record<string, unknown>;
  const positiveMinor = (amount: unknown): amount is string =>
    typeof amount === "string" && /^[1-9]\d{0,38}$/.test(amount);
  if (
    typeof item.publicReference !== "string" ||
    !/^exp_[a-f0-9]{32}$/.test(item.publicReference) ||
    !positiveMinor(item.totalAmount) ||
    typeof item.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(item.currencyCode) ||
    typeof item.status !== "string" ||
    (item.collectionExpiresAt != null &&
      (typeof item.collectionExpiresAt !== "string" ||
        !Number.isFinite(Date.parse(item.collectionExpiresAt)))) ||
    (item.sourceTransactionId !== null && typeof item.sourceTransactionId !== "string") ||
    !Array.isArray(item.participants) ||
    item.participants.length === 0
  )
    throw new Error(invalid);
  const participants: unknown[] = item.participants;
  const ids = new Set<string>();
  const references = new Set<string>();
  let assigned = 0n;
  for (const value of participants) {
    if (typeof value !== "object" || value === null) throw new Error(invalid);
    const part = value as Record<string, unknown>;
    if (
      typeof part.id !== "string" ||
      part.id.length === 0 ||
      ids.has(part.id) ||
      typeof part.participantRef !== "string" ||
      part.participantRef.length === 0 ||
      references.has(part.participantRef) ||
      !positiveMinor(part.amount) ||
      typeof part.status !== "string" ||
      typeof part.reminderCount !== "number" ||
      !Number.isInteger(part.reminderCount) ||
      part.reminderCount < 0 ||
      (part.lastRemindedAt !== null &&
        (typeof part.lastRemindedAt !== "string" ||
          !Number.isFinite(Date.parse(part.lastRemindedAt))))
    )
      throw new Error(invalid);
    ids.add(part.id);
    references.add(part.participantRef);
    assigned += BigInt(part.amount);
  }
  if (assigned > BigInt(item.totalAmount)) throw new Error(invalid);
  return value as ExpenseShare;
}

function parseExpenseGroup(value: unknown): ExpenseGroup {
  if (
    typeof value !== "object" ||
    value === null ||
    !("publicReference" in value) ||
    typeof value.publicReference !== "string" ||
    !/^exg_[a-f0-9]{32}$/.test(value.publicReference) ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    !("description" in value) ||
    (value.description !== null && typeof value.description !== "string") ||
    !("countryCode" in value) ||
    typeof value.countryCode !== "string" ||
    !/^[A-Z]{2}$/.test(value.countryCode) ||
    !("environment" in value) ||
    typeof value.environment !== "string" ||
    !("members" in value) ||
    !Array.isArray(value.members)
  )
    throw new Error("Le groupe de dépenses est invalide.");
  const members: unknown[] = value.members;
  const parsed = members.map((member): ExpenseGroup["members"][number] => {
    if (
      typeof member !== "object" ||
      member === null ||
      !("role" in member) ||
      (member.role !== "OWNER" && member.role !== "MEMBER") ||
      !("firstName" in member) ||
      typeof member.firstName !== "string" ||
      !("mansaIdentifier" in member) ||
      (member.mansaIdentifier !== null && typeof member.mansaIdentifier !== "string")
    )
      throw new Error("Un membre du groupe de dépenses est invalide.");
    return {
      role: member.role,
      firstName: member.firstName,
      mansaIdentifier: member.mansaIdentifier,
    };
  });
  return {
    publicReference: value.publicReference,
    name: value.name,
    description: value.description,
    countryCode: value.countryCode,
    environment: value.environment,
    members: parsed,
  };
}

async function requestPrivateTransfer<T = unknown>(
  session: ClientSession,
  path: string,
  fetcher: Fetcher,
  options?: { body: unknown; method: "POST" | "PATCH"; idempotencyKey?: string },
): Promise<T> {
  const runtime = { ...session, apiBaseUrl: walletStatementApiBaseUrl(session) };
  return withDocumentRequestDeadline((signal) =>
    request(
      runtime,
      path,
      (url, init) => fetcher(url, { ...init, signal, redirect: "error", cache: "no-store" }),
      options,
    ),
  );
}

export async function listExpenseGroups(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ExpenseGroup[]> {
  const values = await requestPrivateTransfer(session, "/v1/transfers/expense-groups/me", fetcher);
  if (!Array.isArray(values)) throw new Error("La liste des groupes de dépenses est invalide.");
  return values.map(parseExpenseGroup);
}
export async function createExpenseGroup(
  session: ClientSession,
  input: {
    name: string;
    description?: string;
    countryCode: string;
    environment: string;
    memberHandles: string[];
  },
  fetcher: Fetcher = fetch,
): Promise<ExpenseGroup> {
  const submitted = {
    ...input,
    name: input.name.trim(),
    memberHandles: input.memberHandles.map((handle) => handle.trim().toLowerCase()).filter(Boolean),
  };
  const created = await requestPrivateTransfer(session, "/v1/transfers/expense-groups", fetcher, {
    method: "POST",
    body: submitted,
  });
  const unconfirmed = "Groupe non confirmé. Actualisez vos groupes avant de réessayer.";
  try {
    const saved = parseExpenseGroup(created);
    if (
      saved.name !== submitted.name ||
      saved.countryCode !== submitted.countryCode ||
      saved.environment !== submitted.environment ||
      saved.members.length !== submitted.memberHandles.length ||
      saved.members.some((member) => member.role !== "MEMBER" || !member.mansaIdentifier) ||
      new Set(saved.members.map((member) => member.mansaIdentifier)).size !== saved.members.length
    )
      throw new Error(unconfirmed);
    return saved;
  } catch {
    throw new Error(unconfirmed);
  }
}
export async function listExpenseShares(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ExpenseShare[]> {
  const values = await requestPrivateTransfer(session, "/v1/transfers/expense-shares/me", fetcher);
  if (!Array.isArray(values)) throw new Error("La liste des partages de dépenses est invalide.");
  return values.map(parseExpenseShare);
}
export async function getOwnedExpenseShare(
  session: ClientSession,
  reference: string,
  fetcher: Fetcher = fetch,
) {
  if (!/^exp_[a-f0-9]{32}$/.test(reference)) throw new Error("Référence de partage invalide.");
  const result = await requestPrivateTransfer(
    session,
    `/v1/transfers/expense-shares/me/reference/${reference}`,
    fetcher,
  );
  const share = parseExpenseShare(result);
  if (share.publicReference !== reference)
    throw new Error("Le partage ne correspond pas à cette référence.");
  return share;
}
export async function findExpenseShareForSource(
  session: ClientSession,
  sourceId: string,
  fetcher: Fetcher = fetch,
) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(sourceId))
    throw new Error("Référence de transaction invalide.");
  const result = await requestPrivateTransfer<{ share: unknown } | null>(
    session,
    `/v1/transfers/expense-shares/me/source/${sourceId}`,
    fetcher,
  );
  if (result?.share === null) return null;
  const share = parseExpenseShare(result?.share);
  if (share.sourceTransactionId !== sourceId)
    throw new Error("Le partage ne correspond pas à cette transaction.");
  return share;
}
export async function createExpenseShare(
  session: ClientSession,
  input: {
    totalAmount: string;
    clientRequestKey?: string;
    currencyCode: string;
    countryCode: string;
    environment: string;
    sourceTransactionId?: string;
    expenseGroupReference?: string;
    participants: { participantRef: string; amount: string; externalGuest?: boolean }[];
  },
  fetcher: Fetcher = fetch,
): Promise<ExpenseShare> {
  const submitted = { ...input, participants: input.participants.map((item) => ({ ...item })) };
  const saved = await requestPrivateTransfer(session, "/v1/transfers/expense-shares", fetcher, {
    method: "POST",
    body: submitted,
  });
  return confirmExpenseShare(saved, submitted);
}

function confirmExpenseShare(saved: unknown, submitted: Parameters<typeof createExpenseShare>[1]) {
  const expected = new Map(
    submitted.participants.map((item) => [item.participantRef.trim().toLowerCase(), item]),
  );
  try {
    const share = parseExpenseShare(saved);
    if (
      share.sourceTransactionId !== (submitted.sourceTransactionId ?? null) ||
      share.currencyCode !== submitted.currencyCode ||
      share.totalAmount !== submitted.totalAmount ||
      share.participants.length !== expected.size ||
      share.participants.some((part) => {
        const original = expected.get(part.participantRef);
        return (
          original?.amount !== part.amount ||
          (original.externalGuest === true &&
            (part.userId !== null || part.paymentRequestPublicReference != null))
        );
      })
    )
      throw new Error("Confirmation invalide.");
    return share;
  } catch {
    throw new Error("Création non confirmée. Actualisez les partages avant de réessayer.");
  }
}

export async function reconcileExpenseShare(
  session: ClientSession,
  input: Parameters<typeof createExpenseShare>[1],
  fetcher: Fetcher = fetch,
) {
  const submitted = { ...input, participants: input.participants.map((item) => ({ ...item })) };
  const result = await requestPrivateTransfer<{ share: unknown } | null>(
    session,
    "/v1/transfers/expense-shares/reconcile",
    fetcher,
    { method: "POST", body: submitted },
  );
  return result?.share === null ? null : confirmExpenseShare(result?.share, submitted);
}
export async function transitionExpenseShare(
  session: ClientSession,
  ref: string,
  action: "cancel" | "close",
  fetcher: Fetcher = fetch,
) {
  const status = action === "close" ? "CLOSED" : "CANCELLED";
  if (!/^exp_[a-f0-9]{32}$/.test(ref)) throw new Error("Référence de partage invalide.");
  const result = await requestPrivateTransfer(
    session,
    `/v1/transfers/expense-shares/${encodeURIComponent(ref)}/${action}`,
    fetcher,
    { method: "POST", body: {} },
  );
  if (
    typeof result !== "object" ||
    result === null ||
    !("publicReference" in result) ||
    result.publicReference !== ref ||
    !("status" in result) ||
    result.status !== status
  )
    throw new Error("Le changement de statut du partage n’est pas confirmé.");
  return parseExpenseShare(result);
}
export async function sendExpenseShareParticipantRequest(
  session: ClientSession,
  ref: string,
  participantId: string,
  fetcher: Fetcher = fetch,
) {
  if (
    !/^exp_[a-f0-9]{32}$/.test(ref) ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(participantId)
  )
    throw new Error("Référence de participant invalide.");
  const result = await requestPrivateTransfer(
    session,
    `/v1/transfers/expense-shares/${encodeURIComponent(ref)}/send/${encodeURIComponent(participantId)}`,
    fetcher,
    { method: "POST", body: {}, idempotencyKey: `expense-send:${participantId}` },
  );
  if (
    typeof result !== "object" ||
    result === null ||
    !("id" in result) ||
    result.id !== participantId ||
    !("status" in result) ||
    result.status !== "PENDING" ||
    !("paymentRequestPublicReference" in result) ||
    typeof result.paymentRequestPublicReference !== "string" ||
    !/^cpr_[a-f0-9]{32}$/.test(result.paymentRequestPublicReference)
  )
    throw new Error("L’envoi de la demande n’est pas confirmé.");
  return { id: participantId, paymentRequestPublicReference: result.paymentRequestPublicReference };
}
export async function remindExpenseShareParticipant(
  session: ClientSession,
  ref: string,
  participantId: string,
  fetcher: Fetcher = fetch,
) {
  if (
    !/^exp_[a-f0-9]{32}$/.test(ref) ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(participantId)
  )
    throw new Error("Référence de participant invalide.");
  const result = await requestPrivateTransfer(
    session,
    `/v1/transfers/expense-shares/${encodeURIComponent(ref)}/remind/${encodeURIComponent(participantId)}`,
    fetcher,
    { method: "POST", body: {} },
  );
  if (
    typeof result !== "object" ||
    result === null ||
    !("id" in result) ||
    result.id !== participantId ||
    !("status" in result) ||
    result.status !== "PENDING" ||
    !("reminderCount" in result) ||
    typeof result.reminderCount !== "number" ||
    !Number.isInteger(result.reminderCount) ||
    result.reminderCount < 1 ||
    !("lastRemindedAt" in result) ||
    typeof result.lastRemindedAt !== "string" ||
    !Number.isFinite(Date.parse(result.lastRemindedAt))
  )
    throw new Error("La relance de ce participant n’est pas confirmée.");
  return {
    id: participantId,
    reminderCount: result.reminderCount,
    lastRemindedAt: result.lastRemindedAt,
  };
}

export function reconcileMansaTransfer(
  session: ClientSession,
  intent: PendingMansaTransfer,
  fetcher: Fetcher = fetch,
): Promise<{ transfer: ClientTransfer | null }> {
  return requestPrivateTransfer(session, "/v1/transfers/mansa/reconcile", fetcher, {
    method: "POST",
    body: intent,
  });
}

export async function quoteMansaTransfer(
  session: ClientSession,
  input: { senderWalletId: string; recipientHandle: string; amount: string },
  fetcher: Fetcher = fetch,
): Promise<MansaTransferQuote> {
  const command = { ...input, recipientHandle: input.recipientHandle.trim().toLowerCase() };
  const quote = await requestPrivateTransfer<Partial<MansaTransferQuote> | null>(
    session,
    "/v1/transfers/mansa/quote",
    fetcher,
    { method: "POST", body: command },
  );
  const minor = /^(0|[1-9]\d{0,38})$/;
  if (
    quote?.senderWallet?.id !== command.senderWalletId ||
    quote.amount !== command.amount ||
    !minor.test(command.amount) ||
    (quote.recipient?.username !== command.recipientHandle &&
      quote.recipient?.mansaIdentifier !== command.recipientHandle) ||
    typeof quote.recipient.mansaIdentifier !== "string" ||
    quote.recipient.mansaIdentifier.length === 0 ||
    typeof quote.recipient.verified !== "boolean" ||
    typeof quote.canProceed !== "boolean" ||
    typeof quote.feeAmount !== "string" ||
    typeof quote.totalDebit !== "string" ||
    !minor.test(quote.feeAmount) ||
    !minor.test(quote.totalDebit) ||
    BigInt(quote.totalDebit) !== BigInt(command.amount) + BigInt(quote.feeAmount)
  )
    throw new Error(
      "Le devis ne correspond pas au destinataire, au wallet ou au montant demandés.",
    );
  return quote as MansaTransferQuote;
}

export function createMansaTransfer(
  session: ClientSession,
  input: Omit<PendingMansaTransfer, "reviewedTransferId">,
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer> {
  const withIdempotencyHeader: Fetcher = (url, init) => {
    const headers = new Headers(init?.headers);
    headers.set("Idempotency-Key", input.idempotencyKey);
    return fetcher(url, { ...init, headers });
  };
  return requestPrivateTransfer(session, "/v1/transfers/mansa", withIdempotencyHeader, {
    method: "POST",
    body: input,
  });
}

export function reconfirmReviewedMansaTransfer(
  session: ClientSession,
  reviewedTransferId: string,
  input: Omit<PendingMansaTransfer, "reviewedTransferId">,
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer> {
  return requestPrivateTransfer(
    session,
    `/v1/transfers/mansa/${encodeURIComponent(reviewedTransferId)}/reconfirm`,
    fetcher,
    { method: "POST", body: input },
  );
}

export async function cancelClientTransfer(
  session: ClientSession,
  transferId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer> {
  const updated = await requestPrivateTransfer<ClientTransfer | null>(
    session,
    `/v1/transfers/${encodeURIComponent(transferId)}/cancel`,
    fetcher,
    { method: "POST", body: {} },
  );
  if (updated?.id !== transferId || updated.status !== "CANCELLED")
    throw new Error("L’annulation de ce virement n’a pas été confirmée.");
  return updated;
}

export function getClientPaymentRequests(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequest[]> {
  return requestPrivateTransfer(session, "/v1/transfers/payment-requests/me", fetcher);
}

export async function getPrivateClientPaymentRequest(
  session: ClientSession,
  reference: string,
  fetcher: Fetcher = fetch,
) {
  if (!/^cpr_[a-f0-9]{32}$/u.test(reference)) throw new Error("Référence de demande invalide.");
  const rows = await requestPrivateTransfer(
    session,
    `/v1/transfers/payment-requests/me?reference=${encodeURIComponent(reference)}`,
    fetcher,
  );
  if (!Array.isArray(rows) || rows.length > 1)
    throw new Error("La demande n’a pas pu être confirmée.");
  const entries: unknown[] = rows;
  if (
    entries.some(
      (row) =>
        typeof row !== "object" ||
        row === null ||
        !("publicReference" in row) ||
        row.publicReference !== reference,
    )
  )
    throw new Error("La demande n’a pas pu être confirmée.");
  return entries as ClientPaymentRequest[];
}

export async function readSharedPaymentRequest(
  session: ClientSession,
  reference: string,
  fetcher: Fetcher = fetch,
) {
  if (!/^cpr_[a-f0-9]{32}$/.test(reference)) throw new Error("Lien de demande invalide.");
  const result = await requestPrivateTransfer<ClientPaymentRequest | null>(
    session,
    `/v1/transfers/payment-requests/shared/${reference}`,
    fetcher,
  );
  if (
    result?.publicReference !== reference ||
    result.audience !== "RECEIVED" ||
    result.status !== "ACTIVE" ||
    typeof result.canDecline !== "boolean" ||
    !/^[A-Z]{3}$/.test(result.currencyCode) ||
    (result.amount !== null && !/^[1-9]\d{0,38}$/.test(result.amount)) ||
    !(Date.parse(result.expiresAt) > Date.now())
  )
    throw new Error("La demande partagée n’a pas été confirmée.");
  return result;
}

export function createClientPaymentRequest(
  session: ClientSession,
  input: {
    recipientHandle?: string;
    amount?: string;
    currencyCode: string;
    countryCode: string;
    environment: string;
    idempotencyKey: string;
    expiresAt?: string;
    reason?: string;
    reference?: string;
  },
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequest> {
  return requestPrivateTransfer(session, "/v1/transfers/payment-requests", fetcher, {
    method: "POST",
    body: input,
  });
}
export function reconcileClientPaymentRequest(
  session: ClientSession,
  input: Parameters<typeof createClientPaymentRequest>[1],
  fetcher: Fetcher = fetch,
): Promise<{ request: ClientPaymentRequest | null }> {
  return requestPrivateTransfer(session, "/v1/transfers/payment-requests/reconcile", fetcher, {
    method: "POST",
    body: input,
  });
}

export function getClientBeneficiaries(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientBeneficiary[]> {
  return requestPrivateTransfer(session, "/v1/transfers/beneficiaries/me", fetcher);
}
export function createClientBeneficiary(
  session: ClientSession,
  input: { recipientHandle: string; nickname?: string },
  fetcher: Fetcher = fetch,
): Promise<ClientBeneficiary> {
  return requestPrivateTransfer(session, "/v1/transfers/beneficiaries", fetcher, {
    method: "POST",
    body: input,
  });
}
export async function updateClientBeneficiary(
  session: ClientSession,
  id: string,
  input: { nickname?: string; isFavorite?: boolean; status?: "ACTIVE" | "HIDDEN" | "BLOCKED" },
  fetcher: Fetcher = fetch,
): Promise<ClientBeneficiary> {
  const command = { ...input };
  const updated = await requestPrivateTransfer<ClientBeneficiary | null>(
    session,
    `/v1/transfers/beneficiaries/${encodeURIComponent(id)}`,
    fetcher,
    {
      method: "PATCH",
      body: command,
    },
  );
  if (
    updated?.id !== id ||
    (command.status !== undefined && updated.status !== command.status) ||
    (command.isFavorite !== undefined && updated.isFavorite !== command.isFavorite) ||
    (command.nickname !== undefined && updated.nickname !== command.nickname.trim())
  )
    throw new Error("La modification de ce bénéficiaire n’a pas été confirmée.");
  return updated;
}
export async function reportClientBeneficiary(
  session: ClientSession,
  id: string,
  input: { reason: string; countryCode: string; environment: string; locale: string },
  fetcher: Fetcher = fetch,
): Promise<{ publicReference: string }> {
  const result = await requestPrivateTransfer<{
    publicReference: string;
    beneficiaryId: string;
  } | null>(session, `/v1/transfers/beneficiaries/${encodeURIComponent(id)}/reports`, fetcher, {
    method: "POST",
    body: input,
  });
  if (result?.beneficiaryId !== id || !/^cbr_[a-f0-9]{32}$/.test(result.publicReference))
    throw new Error("Le signalement de ce bénéficiaire n’a pas été confirmé.");
  return { publicReference: result.publicReference };
}

export async function readTerminalPaymentRequest(
  session: ClientSession,
  reference: string,
  fetcher: Fetcher = fetch,
): Promise<{ publicReference: string; status: "EXPIRED" | "CANCELLED" | "DECLINED" } | null> {
  if (!/^cpr_[a-f0-9]{32}$/.test(reference)) throw new Error("Référence de demande invalide.");
  const envelope = await requestPrivateTransfer(
    session,
    `/v1/transfers/payment-requests/${reference}/terminal`,
    fetcher,
  );
  if (typeof envelope !== "object" || envelope === null || !("terminal" in envelope))
    throw new Error("La clôture de la demande n’a pas été confirmée.");
  const result = envelope.terminal;
  if (result === null) return null;
  if (
    typeof result !== "object" ||
    !("publicReference" in result) ||
    result.publicReference !== reference ||
    !("status" in result) ||
    (result.status !== "EXPIRED" && result.status !== "CANCELLED" && result.status !== "DECLINED")
  )
    throw new Error("La clôture de la demande n’a pas été confirmée.");
  return { publicReference: reference, status: result.status };
}

export async function reconcileRequestAcceptance(
  session: ClientSession,
  reference: string,
  input: {
    payerWalletId: string;
    idempotencyKey: string;
    pricingRuleId: string;
    amount: string;
    expectedTotalDebit: string;
  },
  fetcher: Fetcher = fetch,
) {
  if (!/^cpr_[a-f0-9]{32}$/.test(reference)) throw new Error("Référence de demande invalide.");
  const result = await requestPrivateTransfer<{ accepted: ClientPaymentRequest | null }>(
    session,
    `/v1/transfers/payment-requests/${reference}/accept/reconcile`,
    fetcher,
    { method: "POST", body: input },
  );
  return result.accepted?.publicReference === reference && result.accepted.status === "ACCEPTED"
    ? result.accepted
    : null;
}

export function acceptClientPaymentRequest(
  session: ClientSession,
  publicReference: string,
  input: {
    payerWalletId: string;
    idempotencyKey: string;
    pricingRuleId: string;
    amount?: string;
    expectedTotalDebit?: string;
  },
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequest> {
  const withIdempotencyHeader: Fetcher = (url, init) => {
    const headers = new Headers(init?.headers);
    headers.set("Idempotency-Key", input.idempotencyKey);
    return fetcher(url, { ...init, headers });
  };
  return requestPrivateTransfer(
    session,
    `/v1/transfers/payment-requests/${encodeURIComponent(publicReference)}/accept`,
    withIdempotencyHeader,
    { method: "POST", body: input },
  );
}
export function quoteClientPaymentRequest(
  session: ClientSession,
  publicReference: string,
  input: { amount?: string },
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequestQuote> {
  return requestPrivateTransfer(
    session,
    `/v1/transfers/payment-requests/${encodeURIComponent(publicReference)}/quote`,
    fetcher,
    {
      method: "POST",
      body: input,
    },
  );
}

export async function declineClientPaymentRequest(
  session: ClientSession,
  publicReference: string,
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequest> {
  const updated = await requestPrivateTransfer<ClientPaymentRequest | null>(
    session,
    `/v1/transfers/payment-requests/${encodeURIComponent(publicReference)}/decline`,
    fetcher,
    { method: "POST", body: {} },
  );
  if (updated?.publicReference !== publicReference || updated.status !== "DECLINED")
    throw new Error("Le refus de cette demande n’a pas été confirmé.");
  return updated;
}

export async function cancelClientPaymentRequest(
  session: ClientSession,
  publicReference: string,
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequest> {
  const updated = await requestPrivateTransfer<ClientPaymentRequest | null>(
    session,
    `/v1/transfers/payment-requests/${encodeURIComponent(publicReference)}/cancel`,
    fetcher,
    { method: "POST", body: {} },
  );
  if (updated?.publicReference !== publicReference || updated.status !== "CANCELLED")
    throw new Error("L’annulation de cette demande n’a pas été confirmée.");
  return updated;
}

export function createClientPaymentRequestIdempotencyKey(
  now = Date.now(),
  random = Math.random(),
): string {
  return `client-payment-request-${now.toString(36)}-${random.toString(36).slice(2, 14)}`;
}

export function createTransferIdempotencyKey(now = Date.now(), random = Math.random()): string {
  return `client-transfer-${now.toString(36)}-${random.toString(36).slice(2, 14)}`;
}

export function majorAmountToMinor(amount: string, currencyCode: string): string | null {
  const digits =
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: currencyCode }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  const normalized = amount.trim().replaceAll(" ", "").replace(",", ".");
  const pattern = digits === 0 ? /^\d+$/ : new RegExp(`^\\d+(?:\\.\\d{1,${String(digits)}})?$`);
  if (!pattern.test(normalized)) return null;
  const [major = "", fraction = ""] = normalized.split(".");
  const minor = `${major}${fraction.padEnd(digits, "0")}`.replace(/^0+(?=\d)/, "");
  return /^0+$/.test(minor) ? null : minor;
}

export function transferStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    CANCELLED: "Annulé",
    COMPLETED: "Terminé",
    FAILED: "Échoué",
    PENDING: "En attente",
    PENDING_CONFIRMATION: "À confirmer",
    PROCESSING: "En cours",
    REJECTED: "Refusé",
    REVERSED: "Reversé",
    UNDER_REVIEW: "En revue de conformité",
  };
  return labels[status] ?? status;
}

export function transferEstimatedCompletionLabel(value: string): string {
  const labels: Record<string, string> = {
    IMMEDIATE: "Immédiate",
  };
  return labels[value] ?? value;
}
