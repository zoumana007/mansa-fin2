import type { ClientSession } from "./client-session";

export interface ClientSavingsVault {
  id: string;
  walletId: string;
  title: string;
  category: string;
  imageUrl: string | null;
  targetAmount: string | null;
  targetDate: string | null;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
  balance: string;
  wallet: { id: string; currencyCode: string; countryCode: string; environment: string };
}

type Fetcher = typeof fetch;

async function request<T>(
  session: ClientSession,
  path: string,
  method: "GET" | "POST",
  body?: unknown,
  fetcher: Fetcher = fetch,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json();
  if (!response.ok)
    throw new Error(
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les coffres sont indisponibles.",
    );
  return payload as T;
}

export function listClientSavingsVaults(session: ClientSession, fetcher?: Fetcher) {
  return request<ClientSavingsVault[]>(session, "/v1/savings", "GET", undefined, fetcher);
}

export function createClientSavingsVault(
  session: ClientSession,
  input: {
    sourceWalletId: string;
    title: string;
    category: string;
    targetAmount?: string;
    targetDate?: string;
    initialContribution?: string;
    idempotencyKey: string;
  },
  fetcher?: Fetcher,
) {
  return request<ClientSavingsVault>(session, "/v1/savings", "POST", input, fetcher);
}

export function fundClientSavingsVault(
  session: ClientSession,
  vaultId: string,
  input: { walletId: string; amount: string; idempotencyKey: string },
  fetcher?: Fetcher,
) {
  return request(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/fund`,
    "POST",
    input,
    fetcher,
  );
}

export function withdrawClientSavingsVault(
  session: ClientSession,
  vaultId: string,
  input: { walletId: string; amount: string; idempotencyKey: string },
  fetcher?: Fetcher,
) {
  return request(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/withdraw`,
    "POST",
    input,
    fetcher,
  );
}

export function updateClientSavingsVaultStatus(
  session: ClientSession,
  vaultId: string,
  status: ClientSavingsVault["status"],
  fetcher?: Fetcher,
) {
  return request<ClientSavingsVault>(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/status`,
    "POST",
    { status },
    fetcher,
  );
}
