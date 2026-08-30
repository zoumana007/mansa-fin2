import type { AgentSession } from "./agent-session";

export interface MerchantPaymentReceipt {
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
  environment: string;
  status: string;
  issuedAt: string;
  verificationPayload: string;
  supportReference: string;
}

export interface MerchantQrSummary {
  scope: "QR_CONFIRMED_RECEIPTS";
  period: MerchantQrSummaryPeriod;
  windowStartedAt: string | null;
  confirmedReceiptCount: number;
  confirmedAmount: string;
  currencyCode: string;
  latestConfirmedAt: string | null;
}

export type MerchantQrSummaryPeriod = "P7D" | "P30D" | "ALL";

export interface MerchantReceiptPage {
  items: MerchantPaymentReceipt[];
  nextCursor: string | null;
}

type Fetcher = typeof fetch;

export class MerchantActivityApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function listMerchantPaymentReceipts(
  session: AgentSession,
  period: MerchantQrSummaryPeriod = "P30D",
  cursor?: string,
  fetcher: Fetcher = fetch,
): Promise<MerchantReceiptPage> {
  if (session.merchant === undefined) return { items: [], nextCursor: null };
  const cursorQuery = cursor === undefined ? "" : `&cursor=${encodeURIComponent(cursor)}`;
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/merchants/me/receipts?period=${period}${cursorQuery}`,
    { headers: { authorization: `Bearer ${session.accessToken}` } },
  );
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "L’activité du commerce est indisponible.";
    throw new MerchantActivityApiError(message, response.status);
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("items" in payload) ||
    !Array.isArray(payload.items) ||
    !("nextCursor" in payload)
  )
    throw new MerchantActivityApiError("Réponse d’activité invalide.", 502);
  return payload as MerchantReceiptPage;
}

export async function getMerchantPaymentReceipt(
  session: AgentSession,
  receiptId: string,
  fetcher: Fetcher = fetch,
): Promise<MerchantPaymentReceipt> {
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/payments/me/receipts/${encodeURIComponent(receiptId)}`,
    { headers: { authorization: `Bearer ${session.accessToken}` } },
  );
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le détail de la transaction est indisponible.";
    throw new MerchantActivityApiError(message, response.status);
  }
  if (typeof payload !== "object" || payload === null || !("id" in payload))
    throw new MerchantActivityApiError("Réponse de transaction invalide.", 502);
  return payload as MerchantPaymentReceipt;
}

export async function getMerchantQrSummary(
  session: AgentSession,
  period: MerchantQrSummaryPeriod = "P30D",
  fetcher: Fetcher = fetch,
): Promise<MerchantQrSummary> {
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/merchants/me/qr-summary?period=${period}`,
    { headers: { authorization: `Bearer ${session.accessToken}` } },
  );
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le résumé des encaissements est indisponible.";
    throw new MerchantActivityApiError(message, response.status);
  }
  return payload as MerchantQrSummary;
}
