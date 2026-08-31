import type { AgentSession } from "./agent-session";

type Fetcher = typeof fetch;

export type InventoryLocationType =
  "STORE" | "WAREHOUSE" | "REGISTER" | "VEHICLE" | "DEPOT" | "ZONE" | "SHELF";
export type InventoryBucket =
  "AVAILABLE" | "RESERVED" | "ON_ORDER" | "DAMAGED" | "RETURNED" | "IN_TRANSFER";
export type InventoryMovementType =
  | "ENTRY"
  | "SALE"
  | "RETURN"
  | "TRANSFER"
  | "CORRECTION"
  | "LOSS"
  | "THEFT"
  | "BREAKAGE"
  | "EXPIRATION"
  | "PRODUCTION"
  | "SUPPLIER_RECEIPT"
  | "INVENTORY";

export interface MerchantInventoryLocation {
  id: string;
  publicReference: string;
  type: InventoryLocationType;
  name: string;
  code: string;
  status: "ACTIVE" | "ARCHIVED";
  version: number;
}

export interface MerchantInventoryBalance {
  id: string;
  locationId: string;
  catalogItemId: string;
  catalogVariantId: string | null;
  availableQuantity: string;
  reservedQuantity: string;
  onOrderQuantity: string;
  damagedQuantity: string;
  returnedQuantity: string;
  inTransferQuantity: string;
  minimumQuantity: string | null;
  maximumQuantity: string | null;
  version: number;
}

export interface MerchantInventoryMovement {
  id: string;
  publicReference: string;
  locationId: string;
  catalogItemId: string;
  catalogVariantId: string | null;
  type: InventoryMovementType;
  bucket: InventoryBucket;
  quantityDelta: string;
  quantityAfter: string;
  reason: string | null;
  lotReference: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface MerchantInventoryAlert {
  type: "OUT_OF_STOCK" | "LOW_STOCK" | "OVERSTOCK";
  balanceId: string;
  balanceVersion: number;
  availableQuantity: string;
  minimumQuantity: string | null;
  maximumQuantity: string | null;
  location: { publicReference: string; name: string; code: string };
  catalogItem: { publicReference: string; name: string; sku: string | null };
  catalogVariant: { publicReference: string; name: string; sku: string | null } | null;
  detectedAt: string;
}

export type InventoryCountStatus = "DRAFT" | "COUNTING" | "REVIEW" | "VALIDATED" | "CANCELLED";

export interface MerchantInventoryCountLine {
  id: string;
  inventoryBalanceId: string;
  expectedQuantity: string;
  countedQuantity: string | null;
  varianceQuantity: string | null;
  reason: string | null;
  version: number;
}

export interface MerchantInventoryCount {
  id: string;
  publicReference: string;
  locationId: string;
  status: InventoryCountStatus;
  label: string;
  version: number;
  startedAt: string;
  validatedAt: string | null;
  validationReason: string | null;
  lines: MerchantInventoryCountLine[];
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
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/merchant/inventory/${path}`,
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
        : "Le stock est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export function listMerchantInventoryLocations(session: AgentSession, fetcher: Fetcher = fetch) {
  return request<MerchantInventoryLocation[]>(session, "locations", { method: "GET" }, fetcher);
}

export function createMerchantInventoryLocation(
  session: AgentSession,
  input: { type: InventoryLocationType; name: string; code: string },
  fetcher: Fetcher = fetch,
) {
  return request<MerchantInventoryLocation>(
    session,
    "locations",
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
  );
}

export function listMerchantInventoryBalances(session: AgentSession, fetcher: Fetcher = fetch) {
  return request<MerchantInventoryBalance[]>(session, "balances", { method: "GET" }, fetcher);
}

export function updateMerchantInventoryThresholds(
  session: AgentSession,
  balanceId: string,
  input: {
    expectedVersion: number;
    minimumQuantity?: string | null;
    maximumQuantity?: string | null;
  },
  fetcher: Fetcher = fetch,
) {
  return request<MerchantInventoryBalance>(
    session,
    `balances/${balanceId}/thresholds`,
    { method: "PATCH", body: JSON.stringify(input) },
    fetcher,
  );
}

export function listMerchantInventoryAlerts(session: AgentSession, fetcher: Fetcher = fetch) {
  return request<MerchantInventoryAlert[]>(session, "alerts", { method: "GET" }, fetcher);
}

export function listMerchantInventoryCounts(session: AgentSession, fetcher: Fetcher = fetch) {
  return request<MerchantInventoryCount[]>(session, "counts", { method: "GET" }, fetcher);
}

export function createMerchantInventoryCount(
  session: AgentSession,
  input: { locationId: string; label: string },
  fetcher: Fetcher = fetch,
) {
  return request<MerchantInventoryCount>(
    session,
    "counts",
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
  );
}

export function recordMerchantInventoryCountLine(
  session: AgentSession,
  countId: string,
  lineId: string,
  input: { expectedVersion: number; countedQuantity: string; reason?: string },
  fetcher: Fetcher = fetch,
) {
  return request<MerchantInventoryCountLine>(
    session,
    `counts/${countId}/lines/${lineId}`,
    { method: "PATCH", body: JSON.stringify(input) },
    fetcher,
  );
}

export function reviewMerchantInventoryCount(
  session: AgentSession,
  countId: string,
  expectedVersion: number,
  fetcher: Fetcher = fetch,
) {
  return request<MerchantInventoryCount>(
    session,
    `counts/${countId}/review`,
    { method: "POST", body: JSON.stringify({ expectedVersion }) },
    fetcher,
  );
}

export function validateMerchantInventoryCount(
  session: AgentSession,
  countId: string,
  input: { expectedVersion: number; reason: string },
  fetcher: Fetcher = fetch,
) {
  return request<MerchantInventoryCount>(
    session,
    `counts/${countId}/validate`,
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
  );
}

export function listMerchantInventoryMovements(session: AgentSession, fetcher: Fetcher = fetch) {
  return request<MerchantInventoryMovement[]>(session, "movements", { method: "GET" }, fetcher);
}

export function createMerchantInventoryMovement(
  session: AgentSession,
  input: {
    locationId: string;
    catalogItemId: string;
    catalogVariantId?: string;
    type: InventoryMovementType;
    bucket: InventoryBucket;
    quantityDelta: string;
    expectedVersion?: number;
    reason?: string;
    lotReference?: string;
    expiresAt?: string;
  },
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
) {
  return request<MerchantInventoryMovement>(
    session,
    "movements",
    {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey },
      body: JSON.stringify(input),
    },
    fetcher,
  );
}
