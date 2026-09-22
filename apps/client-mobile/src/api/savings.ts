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
  visibility?: "PRIVATE" | "SHARED";
  withdrawalPolicy?: "FREE" | "OWNER_APPROVAL";
  balance: string;
  wallet: { id: string; currencyCode: string; countryCode: string; environment: string };
}

export interface ClientSavingsVaultParticipant {
  id: string;
  userId: string;
  role: "CONTRIBUTOR" | "VIEWER";
  status: "ACTIVE" | "REMOVED";
  createdAt: string;
}

export interface ClientSavingsRule {
  id: string;
  amount: string;
  frequency: "WEEKLY" | "MONTHLY" | "CUSTOM_DAYS";
  intervalDays: number | null;
  nextExecutionAt: string;
  status: "ACTIVE" | "PAUSED" | "COMPLETED";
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

export function listClientSavingsVaultParticipants(
  session: ClientSession,
  vaultId: string,
  fetcher?: Fetcher,
) {
  return request<ClientSavingsVaultParticipant[]>(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/participants`,
    "GET",
    undefined,
    fetcher,
  );
}

export function addClientSavingsVaultParticipant(
  session: ClientSession,
  vaultId: string,
  input: { userId: string; role: "CONTRIBUTOR" | "VIEWER" },
  fetcher?: Fetcher,
) {
  return request<ClientSavingsVaultParticipant>(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/participants`,
    "POST",
    input,
    fetcher,
  );
}

export function requestClientSavingsVaultWithdrawal(
  session: ClientSession,
  vaultId: string,
  input: { walletId: string; amount: string; idempotencyKey: string },
  fetcher?: Fetcher,
) {
  return request(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/withdrawal-requests`,
    "POST",
    input,
    fetcher,
  );
}

export function listClientSavingsRules(session: ClientSession, vaultId: string, fetcher?: Fetcher) {
  return request<ClientSavingsRule[]>(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/rules`,
    "GET",
    undefined,
    fetcher,
  );
}

export function createClientSavingsRule(
  session: ClientSession,
  vaultId: string,
  input: {
    sourceWalletId: string;
    amount: string;
    frequency: "WEEKLY" | "MONTHLY" | "CUSTOM_DAYS";
    firstExecutionAt: string;
    intervalDays?: string;
    idempotencyKey: string;
  },
  fetcher?: Fetcher,
) {
  return request<ClientSavingsRule>(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/rules`,
    "POST",
    input,
    fetcher,
  );
}
