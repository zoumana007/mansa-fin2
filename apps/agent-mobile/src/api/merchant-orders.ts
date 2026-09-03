import type { AgentSession } from "./agent-session";

export type MerchantOrderStatus =
  | "DRAFT"
  | "PENDING_CONFIRMATION"
  | "CONFIRMED"
  | "ACCEPTED"
  | "IN_PREPARATION"
  | "READY"
  | "FULFILLED"
  | "IN_DELIVERY"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "REJECTED"
  | "EXPIRED"
  | "RETURN_REQUESTED"
  | "PARTIALLY_RETURNED"
  | "RETURNED"
  | "CLOSED";

export interface MerchantOrderLine {
  id: string;
  nameSnapshot: string;
  quantity: string;
  unitPriceAmount: string;
  lineTotalAmount: string;
  preparationStatus: "PENDING" | "IN_PREPARATION" | "READY" | "FULFILLED" | "CANCELLED";
  version: number;
}

export interface MerchantOrderStockReservation {
  publicReference: string;
  status: "ACTIVE" | "RELEASED" | "EXPIRED" | "CONSUMED";
  version: number;
  expiresAt: string;
}

export interface MerchantOrderFulfillmentProof {
  publicReference: string;
  kind: "PICKUP_HANDOFF" | "DELIVERY_COMPLETION";
  method: "OTP" | "QR" | "CUSTOMER_CONFIRMATION" | "PROVIDER_EVENT" | "MANUAL_ATTESTATION";
  recordedAt: string;
}

export interface MerchantOrder {
  id: string;
  publicReference: string;
  locationId: string | null;
  status: MerchantOrderStatus;
  channel: string;
  fulfillmentMode: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  currencyCode: string;
  totalAmount: string;
  note: string | null;
  version: number;
  promisedAt: string | null;
  createdAt: string;
  lines: MerchantOrderLine[];
  stockReservation: MerchantOrderStockReservation | null;
  fulfillmentProofs: MerchantOrderFulfillmentProof[];
}

export interface MerchantOrderTransition {
  orderId: string;
  publicReference: string;
  previousStatus: MerchantOrderStatus;
  status: MerchantOrderStatus;
  version: number;
  changedAt: string;
}

export interface MerchantOrderLineTransition {
  orderId: string;
  orderLineId: string;
  previousStatus: MerchantOrderLine["preparationStatus"];
  status: MerchantOrderLine["preparationStatus"];
  version: number;
  changedAt: string;
}

export type MerchantOrderReturnStatus =
  | "REQUESTED"
  | "APPROVED"
  | "PARTIALLY_RECEIVED"
  | "RECEIVED"
  | "REJECTED"
  | "CANCELLED"
  | "CLOSED";

export interface MerchantOrderReturnLine {
  id: string;
  orderLineId: string;
  requestedQuantity: string;
  receivedQuantity: string;
}

export interface MerchantOrderReturn {
  id: string;
  publicReference: string;
  status: MerchantOrderReturnStatus;
  method: string;
  reasonCode: string;
  reasonDetails: string | null;
  version: number;
  requestedAt: string;
  order: { publicReference: string };
  lines: MerchantOrderReturnLine[];
}

export interface MerchantOrderReturnReceipt {
  publicReference: string;
  resultingStatus: MerchantOrderReturnStatus;
  returnVersion: number;
  receivedAt: string;
  lines: { returnLineId: string; quantity: string }[];
}

type Fetcher = typeof fetch;

export class MerchantOrdersApiError extends Error {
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
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${session.accessToken}`);
  if (init.body !== undefined) headers.set("content-type", "application/json");
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/merchant/orders${path}`,
    {
      ...init,
      headers,
    },
  );
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les commandes sont indisponibles.";
    throw new MerchantOrdersApiError(message, response.status);
  }
  return payload as T;
}

async function returnRequest<T>(
  session: AgentSession,
  path: string,
  init: RequestInit,
  fetcher: Fetcher,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${session.accessToken}`);
  if (init.body !== undefined) headers.set("content-type", "application/json");
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/merchant/returns${path}`,
    { ...init, headers },
  );
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les retours sont indisponibles.";
    throw new MerchantOrdersApiError(message, response.status);
  }
  return payload as T;
}

export function listMerchantOrders(session: AgentSession, fetcher: Fetcher = fetch) {
  return request<MerchantOrder[]>(session, "", { method: "GET" }, fetcher);
}

export function listMerchantOrderReturns(session: AgentSession, fetcher: Fetcher = fetch) {
  return returnRequest<MerchantOrderReturn[]>(session, "", { method: "GET" }, fetcher);
}

export function decideMerchantOrderReturn(
  session: AgentSession,
  request: Pick<MerchantOrderReturn, "id" | "version">,
  targetStatus: "APPROVED" | "REJECTED",
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
) {
  return returnRequest<{ status: MerchantOrderReturnStatus; version: number }>(
    session,
    `/${request.id}/decisions`,
    {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey },
      body: JSON.stringify({
        targetStatus,
        expectedVersion: request.version,
        reason: "Décision enregistrée depuis MANSA Pro",
      }),
    },
    fetcher,
  );
}

export function receiveMerchantOrderReturn(
  session: AgentSession,
  request: Pick<MerchantOrderReturn, "id" | "version">,
  lines: { returnLineId: string; quantity: string }[],
  proofReference: string,
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
) {
  return returnRequest<MerchantOrderReturnReceipt>(
    session,
    `/${request.id}/receipts`,
    {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey },
      body: JSON.stringify({ expectedVersion: request.version, proofReference, lines }),
    },
    fetcher,
  );
}

export function transitionMerchantOrder(
  session: AgentSession,
  order: Pick<MerchantOrder, "id" | "version">,
  targetStatus: MerchantOrderStatus,
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
) {
  return request<MerchantOrderTransition>(
    session,
    `/${order.id}/transitions`,
    {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey },
      body: JSON.stringify({
        expectedVersion: order.version,
        targetStatus,
        reason: "Mise à jour depuis MANSA Pro",
      }),
    },
    fetcher,
  );
}

export function reserveMerchantOrderStock(
  session: AgentSession,
  order: Pick<MerchantOrder, "id" | "version">,
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
) {
  return request<MerchantOrderStockReservation>(
    session,
    `/${order.id}/stock-reservation`,
    {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey },
      body: JSON.stringify({ expectedOrderVersion: order.version, ttlSeconds: 3600 }),
    },
    fetcher,
  );
}

export function transitionMerchantOrderLine(
  session: AgentSession,
  orderId: string,
  line: Pick<MerchantOrderLine, "id" | "version">,
  targetStatus: "IN_PREPARATION" | "READY",
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
) {
  return request<MerchantOrderLineTransition>(
    session,
    `/${orderId}/lines/${line.id}/preparation-transitions`,
    {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey },
      body: JSON.stringify({
        expectedVersion: line.version,
        targetStatus,
        reason: "Préparation depuis MANSA Pro",
      }),
    },
    fetcher,
  );
}

export function createMerchantOrderFulfillmentProof(
  session: AgentSession,
  order: Pick<MerchantOrder, "id" | "version">,
  input: {
    kind: MerchantOrderFulfillmentProof["kind"];
    method: MerchantOrderFulfillmentProof["method"];
    evidenceReference: string;
  },
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
) {
  return request<MerchantOrderFulfillmentProof>(
    session,
    `/${order.id}/fulfillment-proofs`,
    {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey },
      body: JSON.stringify({ ...input, expectedOrderVersion: order.version }),
    },
    fetcher,
  );
}

export function requiredMerchantOrderProof(
  status: MerchantOrderStatus,
  fulfillmentMode: string,
): MerchantOrderFulfillmentProof["kind"] | null {
  const delivery = ["MERCHANT_DELIVERY", "PARTNER_DELIVERY", "CUSTOMER_CARRIER"].includes(
    fulfillmentMode,
  );
  if (status === "READY" && !delivery) return "PICKUP_HANDOFF";
  if (status === "IN_DELIVERY" && delivery) return "DELIVERY_COMPLETION";
  return null;
}

export function nextMerchantOrderLineStatus(
  status: MerchantOrderLine["preparationStatus"],
): "IN_PREPARATION" | "READY" | null {
  if (status === "PENDING") return "IN_PREPARATION";
  if (status === "IN_PREPARATION") return "READY";
  return null;
}

export function nextMerchantOrderStatus(
  status: MerchantOrderStatus,
  fulfillmentMode: string,
): MerchantOrderStatus | null {
  const direct: Partial<Record<MerchantOrderStatus, MerchantOrderStatus>> = {
    DRAFT: "PENDING_CONFIRMATION",
    PENDING_CONFIRMATION: "CONFIRMED",
    CONFIRMED: "ACCEPTED",
    ACCEPTED: "IN_PREPARATION",
    IN_PREPARATION: "READY",
    FULFILLED: "COMPLETED",
    IN_DELIVERY: "DELIVERED",
    DELIVERED: "COMPLETED",
  };
  if (status !== "READY") return direct[status] ?? null;
  return ["MERCHANT_DELIVERY", "PARTNER_DELIVERY", "CUSTOMER_CARRIER"].includes(fulfillmentMode)
    ? "IN_DELIVERY"
    : "FULFILLED";
}
