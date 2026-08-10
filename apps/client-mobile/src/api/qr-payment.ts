export interface ResolvedMerchantQr {
  qrReference: string;
  merchant: { reference: string; tradeName: string; categoryCode: string };
  amount: string;
  currencyCode: string;
  transactionReference: string;
  expiresAt: string;
}

export interface CompletedQrPayment {
  id: string;
  publicReference: string;
  status: "COMPLETED";
  amount: string;
  feeAmount: string;
  currencyCode: string;
  receiptReference: string;
}

type Fetcher = typeof fetch;

export function normalizeMerchantQrPayload(value: string): string | null {
  const normalized = value.trim();
  return normalized.startsWith("mqr_") && normalized.length >= 100 && normalized.length <= 4000
    ? normalized
    : null;
}

export function canUseQrPayment(connectionState: string, hasSession: boolean): boolean {
  return connectionState === "online" && hasSession;
}

export class MansaApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function post<T>(
  baseUrl: string,
  path: string,
  accessToken: string,
  body: unknown,
  fetcher: Fetcher,
): Promise<T> {
  const response = await fetcher(`${baseUrl.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "La demande Mansa a échoué.";
    throw new MansaApiError(message, response.status);
  }
  return payload as T;
}

export function resolveMerchantQr(
  baseUrl: string,
  accessToken: string,
  qrPayload: string,
  fetcher: Fetcher = fetch,
) {
  return post<ResolvedMerchantQr>(
    baseUrl,
    "/v1/merchants/qr/resolve",
    accessToken,
    { qrPayload },
    fetcher,
  );
}

export function payMerchantQr(
  baseUrl: string,
  accessToken: string,
  input: {
    payerWalletId: string;
    qrPayload: string;
    idempotencyKey: string;
    description: string;
  },
  fetcher: Fetcher = fetch,
) {
  return post<CompletedQrPayment>(baseUrl, "/v1/payments/qr", accessToken, input, fetcher);
}

export function createQrPaymentIdempotencyKey(now = Date.now(), random = Math.random()): string {
  return `client-qr-${now.toString(36)}-${random.toString(36).slice(2, 14)}`;
}
