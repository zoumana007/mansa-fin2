import type { ClientSession } from "./client-session";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";
import {
  confirmedSavingsMovement,
  confirmedSavingsEntity,
  parseSavingsParticipants,
  parseSavingsRules,
  parseSavingsVaults,
} from "./savings-contract";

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
  const response = await fetcher(`${walletStatementApiBaseUrl(session)}${path}`, {
    method,
    redirect: "error",
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }).catch(() => {
    throw new Error(
      "Connexion interrompue. Le résultat peut être non confirmé : vérifiez votre coffre et réessayez sans modifier la demande.",
    );
  });
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Reconnectez-vous pour gérer vos coffres."
        : response.status === 403
          ? "Cette action n’est pas autorisée pour ce coffre. Vérifiez son activation dans Mansa Control."
          : response.status === 404
            ? "Ce coffre ou cet élément est introuvable. Actualisez la liste."
            : response.status === 409
              ? "La demande entre en conflit avec l’état du coffre. Actualisez-le avant de réessayer."
              : response.status === 400 || response.status === 422
                ? "Vérifiez les montants, dates, droits et fonds disponibles. La demande a été refusée."
                : "Le résultat n’a pas pu être confirmé. Actualisez votre coffre avant de réessayer.",
    );
  try {
    return (await response.json()) as T;
  } catch {
    throw new Error(
      "Réponse illisible. Le résultat peut être non confirmé : actualisez votre coffre avant de réessayer.",
    );
  }
}

export async function listClientSavingsVaults(session: ClientSession, fetcher?: Fetcher) {
  return parseSavingsVaults(await request(session, "/v1/savings", "GET", undefined, fetcher));
}

export async function createClientSavingsVault(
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
  const result = await request<ClientSavingsVault>(session, "/v1/savings", "POST", input, fetcher);
  confirmedSavingsEntity(result);
  return result;
}

export async function fundClientSavingsVault(
  session: ClientSession,
  vaultId: string,
  input: { walletId: string; amount: string; idempotencyKey: string },
  fetcher?: Fetcher,
) {
  return confirmedSavingsMovement(
    await request(
      session,
      `/v1/savings/${encodeURIComponent(vaultId)}/fund`,
      "POST",
      input,
      fetcher,
    ),
  );
}

export async function withdrawClientSavingsVault(
  session: ClientSession,
  vaultId: string,
  input: { walletId: string; amount: string; idempotencyKey: string },
  fetcher?: Fetcher,
) {
  return confirmedSavingsMovement(
    await request(
      session,
      `/v1/savings/${encodeURIComponent(vaultId)}/withdraw`,
      "POST",
      input,
      fetcher,
    ),
  );
}

export async function updateClientSavingsVaultStatus(
  session: ClientSession,
  vaultId: string,
  status: ClientSavingsVault["status"],
  fetcher?: Fetcher,
) {
  const result = await request<ClientSavingsVault>(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/status`,
    "POST",
    { status },
    fetcher,
  );
  confirmedSavingsEntity(result, vaultId, status);
  return result;
}

export async function listClientSavingsVaultParticipants(
  session: ClientSession,
  vaultId: string,
  fetcher?: Fetcher,
) {
  return parseSavingsParticipants(
    await request(
      session,
      `/v1/savings/${encodeURIComponent(vaultId)}/participants`,
      "GET",
      undefined,
      fetcher,
    ),
  );
}

export async function addClientSavingsVaultParticipant(
  session: ClientSession,
  vaultId: string,
  input: { userId: string; role: "CONTRIBUTOR" | "VIEWER" },
  fetcher?: Fetcher,
) {
  const result = await request<ClientSavingsVaultParticipant>(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/participants`,
    "POST",
    input,
    fetcher,
  );
  confirmedSavingsEntity(result);
  return result;
}

export async function requestClientSavingsVaultWithdrawal(
  session: ClientSession,
  vaultId: string,
  input: { walletId: string; amount: string; idempotencyKey: string },
  fetcher?: Fetcher,
) {
  const result = await request(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/withdrawal-requests`,
    "POST",
    input,
    fetcher,
  );
  confirmedSavingsEntity(result);
  return result;
}

export async function listClientSavingsRules(
  session: ClientSession,
  vaultId: string,
  fetcher?: Fetcher,
) {
  return parseSavingsRules(
    await request(
      session,
      `/v1/savings/${encodeURIComponent(vaultId)}/rules`,
      "GET",
      undefined,
      fetcher,
    ),
  );
}

export async function createClientSavingsRule(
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
  const result = await request(
    session,
    `/v1/savings/${encodeURIComponent(vaultId)}/rules`,
    "POST",
    input,
    fetcher,
  );
  const parsed = parseSavingsRules([result])[0];
  if (parsed === undefined) throw new Error("La programmation n’a pas pu être confirmée.");
  return parsed;
}
