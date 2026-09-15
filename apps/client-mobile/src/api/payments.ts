import type { ClientSession } from "./client-session";

export interface ClientPayment {
  id: string;
  publicReference: string;
  type: "INTERNAL" | "QR";
  status: string;
  amount: string;
  feeAmount: string;
  currencyCode: string;
  description: string;
  completedAt: string | null;
  createdAt: string;
}

export interface ClientPaymentReceipt {
  id: string;
  reference: string;
  paymentReference: string;
  paymentType: string;
  paymentStatus: string;
  merchant: { reference: string; tradeName: string };
  payerMasked: string;
  amount: string;
  feeAmount: string;
  totalAmount: string;
  currencyCode: string;
  countryCode: string;
  status: string;
  issuedAt: string;
  verificationPayload: string;
  supportReference: string;
}

export interface PaymentsOverview {
  payments: ClientPayment[];
  receipts: ClientPaymentReceipt[];
}

type Fetcher = typeof fetch;

async function get<T>(session: ClientSession, path: string, fetcher: Fetcher): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "L’historique des paiements est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export async function getPaymentsOverview(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<PaymentsOverview> {
  const [payments, receipts] = await Promise.all([
    get<ClientPayment[]>(session, "/v1/payments/me", fetcher),
    get<ClientPaymentReceipt[]>(session, "/v1/payments/me/receipts", fetcher),
  ]);
  return { payments, receipts };
}

export function getClientPaymentReceipts(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentReceipt[]> {
  return get<ClientPaymentReceipt[]>(session, "/v1/payments/me/receipts", fetcher);
}

export function getPaymentReceipt(
  session: ClientSession,
  receiptId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientPaymentReceipt> {
  return get<ClientPaymentReceipt>(
    session,
    `/v1/payments/me/receipts/${encodeURIComponent(receiptId)}`,
    fetcher,
  );
}
