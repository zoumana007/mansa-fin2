import type { ClientSession } from "./client-session";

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
