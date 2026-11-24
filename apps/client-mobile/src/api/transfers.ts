import type { ClientSession } from "./client-session";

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
  requester?: { firstName: string; mansaIdentifier: string } | null;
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

type Fetcher = typeof fetch;

async function request<T>(
  session: ClientSession,
  path: string,
  fetcher: Fetcher,
  options?: { body: unknown; method: "POST" | "PATCH" },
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
        : "Le service de transfert est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export function getClientTransfers(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer[]> {
  return request<ClientTransfer[]>(session, "/v1/transfers/me", fetcher);
}

export function getClientTransfer(
  session: ClientSession,
  transferId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer> {
  return request<ClientTransfer>(
    session,
    `/v1/transfers/me/${encodeURIComponent(transferId)}`,
    fetcher,
  );
}

export function getClientTransferReceipts(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientTransferReceipt[]> {
  return request<ClientTransferReceipt[]>(session, "/v1/transfers/me/receipts", fetcher);
}

export function getClientTransferReceipt(
  session: ClientSession,
  receiptId: string,
  fetcher: Fetcher = fetch,
) {
  return request<ClientTransferReceipt>(
    session,
    `/v1/transfers/me/receipts/${encodeURIComponent(receiptId)}`,
    fetcher,
  );
}
export function getScheduledTransfers(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ScheduledTransfer[]> {
  return request(session, "/v1/transfers/scheduled/me", fetcher);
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
  return request(session, "/v1/transfers/scheduled", fetcher, { method: "POST", body: input });
}
export function transitionScheduledTransfer(
  session: ClientSession,
  publicReference: string,
  action: "pause" | "resume" | "cancel",
  fetcher: Fetcher = fetch,
): Promise<ScheduledTransfer> {
  return request(
    session,
    `/v1/transfers/scheduled/${encodeURIComponent(publicReference)}/${action}`,
    fetcher,
    { method: "POST", body: {} },
  );
}

export interface ExpenseShare {
  publicReference: string;
  sourceTransactionId: string | null;
  expenseGroupId?: string | null;
  totalAmount: string;
  currencyCode: string;
  description: string | null;
  status: string;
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
export function listExpenseGroups(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ExpenseGroup[]> {
  return request(session, "/v1/transfers/expense-groups/me", fetcher);
}
export function createExpenseGroup(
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
  return request(session, "/v1/transfers/expense-groups", fetcher, { method: "POST", body: input });
}
export function listExpenseShares(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ExpenseShare[]> {
  return request(session, "/v1/transfers/expense-shares/me", fetcher);
}
export function createExpenseShare(
  session: ClientSession,
  input: {
    totalAmount: string;
    currencyCode: string;
    countryCode: string;
    environment: string;
    sourceTransactionId?: string;
    expenseGroupReference?: string;
    participants: { participantRef: string; amount: string }[];
  },
  fetcher: Fetcher = fetch,
): Promise<ExpenseShare> {
  return request(session, "/v1/transfers/expense-shares", fetcher, { method: "POST", body: input });
}
export function transitionExpenseShare(
  session: ClientSession,
  ref: string,
  action: "cancel" | "close",
  fetcher: Fetcher = fetch,
): Promise<ExpenseShare> {
  return request(
    session,
    `/v1/transfers/expense-shares/${encodeURIComponent(ref)}/${action}`,
    fetcher,
    { method: "POST", body: {} },
  );
}
export function remindExpenseShareParticipant(
  session: ClientSession,
  ref: string,
  participantId: string,
  fetcher: Fetcher = fetch,
): Promise<ExpenseShare["participants"][number]> {
  return request(
    session,
    `/v1/transfers/expense-shares/${encodeURIComponent(ref)}/remind/${encodeURIComponent(participantId)}`,
    fetcher,
    { method: "POST", body: {} },
  );
}

export function quoteMansaTransfer(
  session: ClientSession,
  input: { senderWalletId: string; recipientHandle: string; amount: string },
  fetcher: Fetcher = fetch,
): Promise<MansaTransferQuote> {
  return request<MansaTransferQuote>(session, "/v1/transfers/mansa/quote", fetcher, {
    method: "POST",
    body: input,
  });
}

export function createMansaTransfer(
  session: ClientSession,
  input: {
    senderWalletId: string;
    recipientHandle: string;
    amount: string;
    currencyCode: string;
    countryCode: string;
    environment: string;
    idempotencyKey: string;
    message?: string;
  },
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer> {
  return request<ClientTransfer>(session, "/v1/transfers/mansa", fetcher, {
    method: "POST",
    body: input,
  });
}

export function reconfirmReviewedMansaTransfer(
  session: ClientSession,
  reviewedTransferId: string,
  input: {
    senderWalletId: string;
    recipientHandle: string;
    amount: string;
    currencyCode: string;
    countryCode: string;
    environment: string;
    idempotencyKey: string;
    message?: string;
  },
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer> {
  return request<ClientTransfer>(
    session,
    `/v1/transfers/mansa/${encodeURIComponent(reviewedTransferId)}/reconfirm`,
    fetcher,
    { method: "POST", body: input },
  );
}

export function cancelClientTransfer(
  session: ClientSession,
  transferId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientTransfer> {
  return request<ClientTransfer>(
    session,
    `/v1/transfers/${encodeURIComponent(transferId)}/cancel`,
    fetcher,
    { method: "POST", body: {} },
  );
}

export function getClientPaymentRequests(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequest[]> {
  return request<ClientPaymentRequest[]>(session, "/v1/transfers/payment-requests/me", fetcher);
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
    expiresAt: string;
    reason?: string;
    reference?: string;
  },
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequest> {
  return request<ClientPaymentRequest>(session, "/v1/transfers/payment-requests", fetcher, {
    method: "POST",
    body: input,
  });
}
export function reconcileClientPaymentRequest(
  session: ClientSession,
  input: Parameters<typeof createClientPaymentRequest>[1],
  fetcher: Fetcher = fetch,
): Promise<{ request: ClientPaymentRequest | null }> {
  return request(session, "/v1/transfers/payment-requests/reconcile", fetcher, {
    method: "POST",
    body: input,
  });
}

export function getClientBeneficiaries(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientBeneficiary[]> {
  return request(session, "/v1/transfers/beneficiaries/me", fetcher);
}
export function createClientBeneficiary(
  session: ClientSession,
  input: { recipientHandle: string; nickname?: string },
  fetcher: Fetcher = fetch,
): Promise<ClientBeneficiary> {
  return request(session, "/v1/transfers/beneficiaries", fetcher, { method: "POST", body: input });
}
export function updateClientBeneficiary(
  session: ClientSession,
  id: string,
  input: { nickname?: string; isFavorite?: boolean; status?: "ACTIVE" | "HIDDEN" | "BLOCKED" },
  fetcher: Fetcher = fetch,
): Promise<ClientBeneficiary> {
  return request(session, `/v1/transfers/beneficiaries/${encodeURIComponent(id)}`, fetcher, {
    method: "PATCH",
    body: input,
  });
}
export function reportClientBeneficiary(
  session: ClientSession,
  id: string,
  input: { reason: string; countryCode: string; environment: string; locale: string },
  fetcher: Fetcher = fetch,
): Promise<{ publicReference: string }> {
  return request(
    session,
    `/v1/transfers/beneficiaries/${encodeURIComponent(id)}/reports`,
    fetcher,
    { method: "POST", body: input },
  );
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
  return request<ClientPaymentRequest>(
    session,
    `/v1/transfers/payment-requests/${encodeURIComponent(publicReference)}/accept`,
    fetcher,
    { method: "POST", body: input },
  );
}
export function quoteClientPaymentRequest(
  session: ClientSession,
  publicReference: string,
  input: { amount?: string },
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequestQuote> {
  return request(
    session,
    `/v1/transfers/payment-requests/${encodeURIComponent(publicReference)}/quote`,
    fetcher,
    {
      method: "POST",
      body: input,
    },
  );
}

export function declineClientPaymentRequest(
  session: ClientSession,
  publicReference: string,
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequest> {
  return request<ClientPaymentRequest>(
    session,
    `/v1/transfers/payment-requests/${encodeURIComponent(publicReference)}/decline`,
    fetcher,
    { method: "POST", body: {} },
  );
}

export function cancelClientPaymentRequest(
  session: ClientSession,
  publicReference: string,
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentRequest> {
  return request<ClientPaymentRequest>(
    session,
    `/v1/transfers/payment-requests/${encodeURIComponent(publicReference)}/cancel`,
    fetcher,
    { method: "POST", body: {} },
  );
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
