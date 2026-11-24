import { withDocumentRequestDeadline } from "./document-request-deadline";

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
  receiptId?: string;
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
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(`${baseUrl.replace(/\/$/, "")}${path}`, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal,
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
  });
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

export async function payMerchantQr(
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
  return parseCompletedQrPayment(
    await post<unknown>(baseUrl, "/v1/payments/qr", accessToken, input, fetcher),
  );
}

export async function verifyPendingMerchantQr(
  baseUrl: string,
  token: string,
  command: Parameters<typeof payMerchantQr>[2],
  fetcher: Fetcher = fetch,
) {
  const value = await post<unknown>(
    baseUrl,
    "/v1/payments/qr/resolve-pending",
    token,
    command,
    fetcher,
  );
  if (typeof value !== "object" || value === null || !("state" in value))
    throw new Error("Vérification QR invalide.");
  if (value.state === "UNKNOWN") return { state: "UNKNOWN" as const };
  if (value.state === "NOT_EXECUTED") return { state: "NOT_EXECUTED" as const };
  if (value.state === "COMPLETED" && "payment" in value)
    return { state: "COMPLETED" as const, payment: parseCompletedQrPayment(value.payment) };
  throw new Error("Vérification QR invalide.");
}

export function parseCompletedQrPayment(value: unknown): CompletedQrPayment {
  if (
    typeof value !== "object" ||
    value === null ||
    !("status" in value) ||
    value.status !== "COMPLETED" ||
    !("id" in value) ||
    typeof value.id !== "string" ||
    value.id.length === 0 ||
    !("publicReference" in value) ||
    typeof value.publicReference !== "string" ||
    !/^pay_[a-zA-Z0-9_-]+$/.test(value.publicReference) ||
    !("receiptReference" in value) ||
    typeof value.receiptReference !== "string" ||
    !/^rcp_[a-zA-Z0-9_-]+$/.test(value.receiptReference) ||
    !("amount" in value) ||
    typeof value.amount !== "string" ||
    !/^[1-9]\d{0,38}$/.test(value.amount) ||
    !("feeAmount" in value) ||
    typeof value.feeAmount !== "string" ||
    !/^(?:0|[1-9]\d{0,38})$/.test(value.feeAmount) ||
    !("currencyCode" in value) ||
    typeof value.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(value.currencyCode)
  ) {
    throw new Error("Le résultat du paiement n’est pas confirmé.");
  }
  return {
    id: value.id,
    publicReference: value.publicReference,
    status: value.status,
    receiptReference: value.receiptReference,
    ...("receiptId" in value &&
    typeof value.receiptId === "string" &&
    /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value.receiptId)
      ? { receiptId: value.receiptId }
      : {}),
    amount: value.amount,
    feeAmount: value.feeAmount,
    currencyCode: value.currencyCode,
  };
}

export function createQrPaymentIdempotencyKey(now = Date.now(), random = Math.random()): string {
  return `client-qr-${now.toString(36)}-${random.toString(36).slice(2, 14)}`;
}
