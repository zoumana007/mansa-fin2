import type { ClientSession } from "./client-session";

export interface ClientAddress {
  id: string;
  label: string;
  recipientName: string;
  line1: string | null;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  neighborhood: string | null;
  landmark: string | null;
  contactPhone: string | null;
  deliveryInstructions: string | null;
  pickupPointLabel: string | null;
  countryCode: string;
  isDelivery: boolean;
  locationPoint: ClientAddressLocation | null;
  updatedAt: string;
}

export interface ClientAddressLocation {
  latitude: string;
  longitude: string;
  accuracyMeters: number | null;
  purpose: string;
  precisionClass: string;
}

export interface ClientAddressLocationInput {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}

export type ClientAddressInput = Omit<
  ClientAddress,
  | "id"
  | "updatedAt"
  | "locationPoint"
  | "line1"
  | "neighborhood"
  | "landmark"
  | "contactPhone"
  | "deliveryInstructions"
  | "pickupPointLabel"
> & {
  line1?: string | null;
  location?: ClientAddressLocationInput;
  neighborhood?: string | null;
  landmark?: string | null;
  contactPhone?: string | null;
  deliveryInstructions?: string | null;
  pickupPointLabel?: string | null;
};

export interface ClientAddressMode {
  countryCode: string;
  version: number;
  manualEntryEnabled: boolean;
  mapSelectionEnabled: boolean;
  mapStyleUrl: string | null;
  mapAttribution: string | null;
}
type Fetcher = typeof fetch;

async function request<T>(
  session: ClientSession,
  path: string,
  init: RequestInit = {},
  fetcher: Fetcher = fetch,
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
        : "Les adresses sont indisponibles.";
    throw new Error(message);
  }
  return payload as T;
}

export function listClientAddresses(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientAddress[]> {
  return request(session, "/v1/profiles/me/addresses", {}, fetcher);
}

export function createClientAddress(
  session: ClientSession,
  input: ClientAddressInput,
  fetcher: Fetcher = fetch,
): Promise<ClientAddress> {
  return request(
    session,
    "/v1/profiles/me/addresses",
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
  );
}

export function updateClientAddress(
  session: ClientSession,
  addressId: string,
  input: Partial<ClientAddressInput>,
  fetcher: Fetcher = fetch,
): Promise<ClientAddress> {
  return request(
    session,
    `/v1/profiles/me/addresses/${encodeURIComponent(addressId)}`,
    { method: "PUT", body: JSON.stringify(input) },
    fetcher,
  );
}

export function archiveClientAddress(
  session: ClientSession,
  addressId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientAddress> {
  return request<ClientAddress>(
    session,
    `/v1/profiles/me/addresses/${encodeURIComponent(addressId)}`,
    { method: "DELETE" },
    fetcher,
  );
}

export function removeClientAddressLocation(
  session: ClientSession,
  addressId: string,
  fetcher: Fetcher = fetch,
): Promise<{ removed: boolean }> {
  return request(
    session,
    `/v1/profiles/me/addresses/${encodeURIComponent(addressId)}/location`,
    { method: "DELETE" },
    fetcher,
  );
}

export function getClientAddressMode(
  session: ClientSession,
  countryCode: string,
  fetcher: Fetcher = fetch,
): Promise<ClientAddressMode> {
  return request(
    session,
    `/v1/address-modes/${encodeURIComponent(countryCode.trim().toUpperCase())}`,
    {},
    fetcher,
  );
}
