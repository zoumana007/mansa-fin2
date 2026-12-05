import type { ClientSession } from "./client-session";
import { requestPrivateAccount } from "./private-account-request";

export interface PaymentConversation {
  publicReference: string;
  kind: "DIRECT" | "GROUP";
  createdAt: string;
  updatedAt: string;
  expenseGroup: { publicReference: string; name: string } | null;
  participants: {
    role: "OWNER" | "MEMBER";
    user: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
  }[];
}

export interface ConversationDeviceKey {
  keyId: string;
  algorithm: "X25519";
  fingerprint: string;
  createdAt: string;
}

export interface PaymentConversationEnvelope {
  algorithm: "X25519_XSALSA20_POLY1305_V1";
  nonce: string;
  ciphertext: string;
  createdAt: string;
  message: {
    publicReference: string;
    senderUserId: string;
    createdAt: string;
    senderDeviceKey: { keyId: string; publicKey: string };
  };
}

export interface PaymentConversationEnvelopePage {
  items: PaymentConversationEnvelope[];
  nextCursor: string | null;
}

interface ExpenseProgressBreakdown {
  awaitingPayment: number;
  unsent: number;
  guests: number;
  expired: number;
}

export interface ConversationExpense {
  publicReference: string;
  totalAmount: string;
  currencyCode: string;
  status: string;
  createdAt: string;
  myPart: {
    amount: string;
    status: string;
    requestReference?: string;
    receipt?: { id: string; reference: string; operationReference: string };
  } | null;
  canManage?: true;
  progress?: { total: number; paid: number; pending: number; breakdown?: ExpenseProgressBreakdown };
}
export interface ConversationTransfer {
  publicReference: string;
  amount: string;
  currencyCode: string;
  direction: "SENT" | "RECEIVED";
  type: string;
  status: string;
  createdAt: string;
  receipt?: { id: string; reference: string };
}

export async function getConversationTransfers(
  session: ClientSession,
  reference: string,
  fetcher: typeof fetch = fetch,
) {
  if (!/^pcv_[a-f0-9]{32}$/.test(reference)) throw new Error("Discussion invalide.");
  const raw = await requestPrivateAccount<unknown>(
    session,
    `/v1/payment-conversations/${reference}/transfers`,
    { method: "GET", error: "Les virements du fil sont indisponibles." },
    fetcher,
  );
  if (!Array.isArray(raw)) throw new Error("Historique des virements invalide.");
  const items: unknown[] = raw;
  return items.map((value): ConversationTransfer => {
    if (typeof value !== "object" || value === null) throw new Error("Virement du fil invalide.");
    const item = value as Record<string, unknown>;
    if (
      typeof item.publicReference !== "string" ||
      !/^(?:trf|pay)_[a-f0-9]{32}$/.test(item.publicReference) ||
      typeof item.amount !== "string" ||
      !/^[1-9]\d{0,38}$/.test(item.amount) ||
      typeof item.currencyCode !== "string" ||
      !/^[A-Z]{3}$/.test(item.currencyCode) ||
      (item.direction !== "SENT" && item.direction !== "RECEIVED") ||
      typeof item.type !== "string" ||
      typeof item.status !== "string" ||
      typeof item.createdAt !== "string" ||
      !Number.isFinite(Date.parse(item.createdAt))
    )
      throw new Error("Virement du fil invalide.");
    const receipt = item.receipt;
    const receiptLink =
      item.publicReference.startsWith("trf_") &&
      typeof receipt === "object" &&
      receipt !== null &&
      "id" in receipt &&
      typeof receipt.id === "string" &&
      /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(receipt.id) &&
      "reference" in receipt &&
      typeof receipt.reference === "string" &&
      /^trr_[a-f0-9]{32}$/.test(receipt.reference)
        ? { id: receipt.id, reference: receipt.reference }
        : undefined;
    return {
      publicReference: item.publicReference,
      amount: item.amount,
      currencyCode: item.currencyCode,
      direction: item.direction,
      type: item.type,
      status: item.status,
      createdAt: item.createdAt,
      ...(receiptLink === undefined ? {} : { receipt: receiptLink }),
    };
  });
}

export async function getConversationExpenses(
  session: ClientSession,
  reference: string,
  fetcher: typeof fetch = fetch,
  expenseReference?: string,
) {
  if (!/^pcv_[a-f0-9]{32}$/.test(reference)) throw new Error("Discussion invalide.");
  if (expenseReference !== undefined && !/^exp_[a-f0-9]{32}$/.test(expenseReference))
    throw new Error("Référence de partage invalide.");
  const query = expenseReference === undefined ? "" : `?expenseReference=${expenseReference}`;
  const raw = await requestPrivateAccount<unknown>(
    session,
    `/v1/payment-conversations/${reference}/expense-shares${query}`,
    { method: "GET", error: "Les partages du fil sont indisponibles." },
    fetcher,
  );
  if (!Array.isArray(raw)) throw new Error("Historique des partages invalide.");
  if (
    expenseReference !== undefined &&
    (raw.length > 1 ||
      raw.some(
        (row: unknown) =>
          typeof row !== "object" ||
          row === null ||
          !("publicReference" in row) ||
          row.publicReference !== expenseReference,
      ))
  )
    throw new Error("Le partage ne correspond pas à cette référence.");
  const items: unknown[] = raw;
  return items.map((value): ConversationExpense => {
    if (typeof value !== "object" || value === null) throw new Error("Partage du fil invalide.");
    const item = value as Record<string, unknown>;
    if (
      typeof item.publicReference !== "string" ||
      !/^exp_[a-f0-9]{32}$/.test(item.publicReference) ||
      typeof item.totalAmount !== "string" ||
      !/^[1-9]\d{0,38}$/.test(item.totalAmount) ||
      typeof item.currencyCode !== "string" ||
      !/^[A-Z]{3}$/.test(item.currencyCode) ||
      typeof item.status !== "string" ||
      typeof item.createdAt !== "string" ||
      !Number.isFinite(Date.parse(item.createdAt))
    )
      throw new Error("Partage du fil invalide.");
    let myPart: ConversationExpense["myPart"] = null;
    if (item.myPart !== null) {
      if (
        typeof item.myPart !== "object" ||
        !("amount" in item.myPart) ||
        typeof item.myPart.amount !== "string" ||
        !/^[1-9]\d{0,38}$/.test(item.myPart.amount) ||
        BigInt(item.myPart.amount) > BigInt(item.totalAmount) ||
        !("status" in item.myPart) ||
        typeof item.myPart.status !== "string"
      )
        throw new Error("Part du fil invalide.");
      const requestReference =
        "requestReference" in item.myPart ? item.myPart.requestReference : null;
      const receipt = "receipt" in item.myPart ? item.myPart.receipt : null;
      const paidReceipt =
        item.myPart.status === "PAID" &&
        typeof receipt === "object" &&
        receipt !== null &&
        "id" in receipt &&
        typeof receipt.id === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
          receipt.id,
        ) &&
        "reference" in receipt &&
        typeof receipt.reference === "string" &&
        /^trr_[a-f0-9]{32}$/.test(receipt.reference) &&
        "operationReference" in receipt &&
        typeof receipt.operationReference === "string" &&
        /^trf_[a-f0-9]{32}$/.test(receipt.operationReference)
          ? {
              id: receipt.id,
              reference: receipt.reference,
              operationReference: receipt.operationReference,
            }
          : undefined;
      myPart = {
        amount: item.myPart.amount,
        status: item.myPart.status,
        ...(paidReceipt === undefined ? {} : { receipt: paidReceipt }),
        ...(item.status === "OPEN" &&
        item.myPart.status === "PENDING" &&
        typeof requestReference === "string" &&
        /^cpr_[a-f0-9]{32}$/.test(requestReference)
          ? { requestReference }
          : {}),
      };
    }
    return {
      publicReference: item.publicReference,
      totalAmount: item.totalAmount,
      currencyCode: item.currencyCode,
      status: item.status,
      createdAt: item.createdAt,
      myPart,
      ...(item.canManage === true ? { canManage: true as const } : {}),
      ...validatedExpenseProgress(item.progress),
    };
  });
}

function validatedExpenseProgress(value: unknown): Pick<ConversationExpense, "progress"> {
  if (
    typeof value !== "object" ||
    value === null ||
    !("total" in value) ||
    typeof value.total !== "number" ||
    !Number.isSafeInteger(value.total) ||
    value.total < 1 ||
    !("paid" in value) ||
    typeof value.paid !== "number" ||
    !Number.isSafeInteger(value.paid) ||
    value.paid < 0 ||
    !("pending" in value) ||
    typeof value.pending !== "number" ||
    !Number.isSafeInteger(value.pending) ||
    value.pending < 0 ||
    value.paid > value.total ||
    value.pending > value.total - value.paid
  )
    return {};
  const { total, paid, pending } = value;
  const row = value as Record<string, unknown>;
  const { awaitingPayment, unsent, guests, expired } = row;
  const isCount = (count: unknown): count is number =>
    typeof count === "number" && Number.isSafeInteger(count) && count >= 0;
  const breakdown =
    isCount(awaitingPayment) &&
    isCount(unsent) &&
    isCount(guests) &&
    isCount(expired) &&
    awaitingPayment <= pending &&
    unsent <= pending - awaitingPayment &&
    guests === pending - awaitingPayment - unsent &&
    expired <= total - paid - pending
      ? { awaitingPayment, unsent, guests, expired }
      : undefined;
  return { progress: { total, paid, pending, ...(breakdown === undefined ? {} : { breakdown }) } };
}

export interface ConversationRecipientDeviceKey {
  keyId: string;
  userId: string;
  algorithm: "X25519";
  publicKey: string;
  fingerprint: string;
  isCurrentUser: boolean;
}

type Fetcher = typeof fetch;

async function request<T>(
  session: ClientSession,
  path: string,
  fetcher: Fetcher,
  options?: { method: "POST" | "PUT"; body: unknown },
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method: options?.method ?? "GET",
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(options === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(options === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "La messagerie chiffrée est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export function getPaymentConversations(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<PaymentConversation[]> {
  return request(session, "/v1/payment-conversations", fetcher);
}

export async function getOwnPaymentConversation(
  session: ClientSession,
  reference: string,
  fetcher: Fetcher = fetch,
): Promise<PaymentConversation> {
  if (!/^pcv_[a-f0-9]{32}$/.test(reference)) throw new Error("Discussion invalide.");
  const found = await requestPrivateAccount<
    (Omit<PaymentConversation, "kind"> & { kind: unknown }) | null
  >(
    session,
    `/v1/payment-conversations/me/thread/${reference}`,
    { method: "GET", error: "Cette discussion est indisponible." },
    fetcher,
  );
  if (
    found?.publicReference !== reference ||
    (found.kind !== "DIRECT" && found.kind !== "GROUP") ||
    !Array.isArray(found.participants)
  )
    throw new Error("La discussion ne correspond pas à cette référence.");
  return { ...found, kind: found.kind };
}

export function getOwnConversationDeviceKeys(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ConversationDeviceKey[]> {
  return request(session, "/v1/payment-conversations/device-keys/me", fetcher);
}

/** Only public X25519 material may be supplied here; private keys stay on device. */
export function registerConversationDeviceKey(
  session: ClientSession,
  input: { keyId: string; publicKey: string },
  fetcher: Fetcher = fetch,
): Promise<ConversationDeviceKey> {
  return request(session, "/v1/payment-conversations/device-keys/me", fetcher, {
    method: "PUT",
    body: input,
  });
}

export function getPaymentConversationEnvelopes(
  session: ClientSession,
  conversationReference: string,
  before?: string,
  fetcher: Fetcher = fetch,
): Promise<PaymentConversationEnvelopePage> {
  const query = before === undefined ? "" : `?before=${encodeURIComponent(before)}`;
  return request(
    session,
    `/v1/payment-conversations/${encodeURIComponent(conversationReference)}/messages${query}`,
    fetcher,
  );
}

export function getPaymentConversationDeviceKeys(
  session: ClientSession,
  conversationReference: string,
  fetcher: Fetcher = fetch,
): Promise<ConversationRecipientDeviceKey[]> {
  return request(
    session,
    `/v1/payment-conversations/${encodeURIComponent(conversationReference)}/device-keys`,
    fetcher,
  );
}

/**
 * The caller must encrypt before this request. There is intentionally no
 * plaintext `message`, `body` or `content` argument in the mobile API.
 */
export function submitPaymentConversationEnvelopes(
  session: ClientSession,
  conversationReference: string,
  input: {
    clientMessageId: string;
    envelopes: {
      recipientKeyId: string;
      algorithm: "X25519_XSALSA20_POLY1305_V1";
      nonce: string;
      ciphertext: string;
    }[];
  },
  fetcher: Fetcher = fetch,
): Promise<{ publicReference: string; createdAt: string }> {
  return request(
    session,
    `/v1/payment-conversations/${encodeURIComponent(conversationReference)}/messages`,
    fetcher,
    { method: "POST", body: input },
  );
}
