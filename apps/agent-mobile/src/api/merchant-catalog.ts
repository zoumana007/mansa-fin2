import type { AgentSession } from "./agent-session";

export type CatalogItemType = "PRODUCT" | "SERVICE" | "PACKAGE" | "FEE" | "OTHER";

export interface MerchantCatalogItem {
  id: string;
  publicReference: string;
  categoryId: string | null;
  type: CatalogItemType;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  name: string;
  description: string | null;
  sku: string | null;
  barcode: string | null;
  priceAmount: string;
  currencyCode: string;
  unit: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMerchantCatalogItem {
  type: CatalogItemType;
  name: string;
  priceAmount: string;
  currencyCode: string;
  unit: string;
  sku?: string;
  description?: string;
  barcode?: string;
  categoryId?: string;
}

export interface UpdateMerchantCatalogItem {
  expectedVersion: number;
  type?: CatalogItemType;
  name?: string;
  priceAmount?: string;
  unit?: string;
  sku?: string;
  description?: string;
  barcode?: string;
  categoryId?: string;
  status?: MerchantCatalogItem["status"];
}

type Fetcher = typeof fetch;

export class MerchantCatalogApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(
  session: AgentSession,
  init: RequestInit,
  fetcher: Fetcher,
  itemId?: string,
  resource = "products",
): Promise<T> {
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/merchant/catalog/${resource}${itemId === undefined ? "" : `/${itemId}`}`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
    },
  );
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le catalogue est indisponible.";
    throw new MerchantCatalogApiError(message, response.status);
  }
  return payload as T;
}

export interface MerchantCatalogCategory {
  id: string;
  publicReference: string;
  parentId: string | null;
  name: string;
  status: "ACTIVE" | "ARCHIVED";
  version: number;
}

export function listMerchantCatalogCategories(session: AgentSession, fetcher: Fetcher = fetch) {
  return request<MerchantCatalogCategory[]>(
    session,
    { method: "GET" },
    fetcher,
    undefined,
    "categories",
  );
}

export function createMerchantCatalogCategory(
  session: AgentSession,
  name: string,
  parentId?: string,
  fetcher: Fetcher = fetch,
) {
  return request<MerchantCatalogCategory>(
    session,
    {
      method: "POST",
      body: JSON.stringify({ name, ...(parentId === undefined ? {} : { parentId }) }),
    },
    fetcher,
    undefined,
    "categories",
  );
}

export function listMerchantCatalog(session: AgentSession, fetcher: Fetcher = fetch) {
  return request<MerchantCatalogItem[]>(session, { method: "GET" }, fetcher);
}

export function createMerchantCatalogItem(
  session: AgentSession,
  input: CreateMerchantCatalogItem,
  fetcher: Fetcher = fetch,
) {
  return request<MerchantCatalogItem>(
    session,
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
  );
}

export function updateMerchantCatalogItem(
  session: AgentSession,
  itemId: string,
  input: UpdateMerchantCatalogItem,
  fetcher: Fetcher = fetch,
) {
  return request<MerchantCatalogItem>(
    session,
    { method: "PATCH", body: JSON.stringify(input) },
    fetcher,
    itemId,
  );
}
