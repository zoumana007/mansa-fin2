import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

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
  idempotencyKey?: string,
): Promise<T> {
  const destination = walletStatementApiBaseUrl({ apiBaseUrl: baseUrl });
  const payloadBody = JSON.stringify(body);
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(`${destination}${path}`, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
        ...(idempotencyKey === undefined ? {} : { "idempotency-key": idempotencyKey }),
      },
      body: payloadBody,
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

export async function resolveMerchantQr(
  baseUrl: string,
  accessToken: string,
  qrPayload: string,
  fetcher: Fetcher = fetch,
) {
  const result = await post<Partial<ResolvedMerchantQr> | null>(
    baseUrl,
    "/v1/merchants/qr/resolve",
    accessToken,
    { qrPayload },
    fetcher,
  );
  if (
    typeof result?.qrReference !== "string" ||
    !/^mqr_[a-zA-Z0-9_-]+$/.test(result.qrReference) ||
    typeof result.merchant?.reference !== "string" ||
    result.merchant.reference.length === 0 ||
    typeof result.merchant.tradeName !== "string" ||
    result.merchant.tradeName.trim().length === 0 ||
    typeof result.merchant.categoryCode !== "string" ||
    typeof result.amount !== "string" ||
    !/^[1-9]\d{0,38}$/.test(result.amount) ||
    typeof result.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(result.currencyCode) ||
    typeof result.transactionReference !== "string" ||
    result.transactionReference.trim().length === 0 ||
    typeof result.expiresAt !== "string" ||
    !Number.isFinite(Date.parse(result.expiresAt))
  )
    throw new Error("Les détails du QR n’ont pas été confirmés par Mansa.");
  return result as ResolvedMerchantQr;
}

export function isMerchantQrCurrent(expiresAt: string, now = Date.now()): boolean {
  return Date.parse(expiresAt) > now;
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
    await post<unknown>(
      baseUrl,
      "/v1/payments/qr",
      accessToken,
      input,
      fetcher,
      input.idempotencyKey,
    ),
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
