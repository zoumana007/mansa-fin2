import type { AgentSession } from "./agent-session";

export interface CreatedMerchantQr {
  qrReference: string;
  qrPayload: string;
  expiresAt: string;
}

export interface MerchantQrActivity {
  id: string;
  publicReference: string;
  status: "ACTIVE" | "CONSUMED" | "CANCELLED" | "EXPIRED";
  amount: string;
  currencyCode: string;
  transactionReference: string;
  expiresAt: string;
  createdAt: string;
  paymentReference: string | null;
}

type Fetcher = typeof fetch;

export class MerchantQrApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(
  session: AgentSession,
  path: string,
  init: RequestInit,
  fetcher: Fetcher,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(init.body === undefined ? {} : { "content-type": "application/json" }),
    },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le service QR commerçant est indisponible.";
    throw new MerchantQrApiError(message, response.status);
  }
  return payload as T;
}

export function createMerchantQr(
  session: AgentSession,
  input: { amount: string; transactionReference: string; expirationSeconds: number },
  fetcher: Fetcher = fetch,
): Promise<CreatedMerchantQr> {
  return request(
    session,
    "/v1/merchants/me/qr/dynamic",
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
  );
}

export function listMerchantQr(
  session: AgentSession,
  fetcher: Fetcher = fetch,
): Promise<MerchantQrActivity[]> {
  return request(session, "/v1/merchants/me/qr", { method: "GET" }, fetcher);
}

export function cancelMerchantQr(
  session: AgentSession,
  qrId: string,
  reason: string,
  fetcher: Fetcher = fetch,
): Promise<MerchantQrActivity> {
  return request(
    session,
    `/v1/merchants/me/qr/${encodeURIComponent(qrId)}/cancel`,
    { method: "PATCH", body: JSON.stringify({ reason }) },
    fetcher,
  );
}
