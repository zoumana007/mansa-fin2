import type { ClientSession } from "./client-session";

export interface ClientCashAgent {
  publicReference: string;
  type: "STANDARD" | "PREMIUM" | "PARTNER_BRANCH" | "MANSA_BRANCH";
  status: "ACTIVE";
  countryCode: string;
  activatedAt: string | null;
  displayName: null;
  address: null;
  city: null;
  coordinates: null;
}

export interface ClientCashAgentDirectory {
  wallet: {
    id: string;
    countryCode: string;
    currencyCode: string;
    environment: string;
  };
  agents: ClientCashAgent[];
  locationDataAvailable: boolean;
}

export interface ClientCashFeeQuote {
  operationType: "DEPOSIT" | "WITHDRAWAL";
  currencyCode: string;
  amount: string;
  feeAmount: string;
  totalCustomerDebit: string;
  ruleVersion: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface ClientCashWithdrawalAuthorization {
  authorizationId: string;
  authorizationToken?: string;
  status: "ACTIVE" | "CONSUMED" | "EXPIRED" | "CANCELLED";
  agentReference: string;
  amount: string;
  feeAmount: string;
  totalCustomerDebit: string;
  currencyCode: string;
  expiresAt: string;
  consumedAt?: string | null;
  createdAt?: string;
  withdrawal?: { id: string; publicReference: string; status: string } | null;
}

export interface ClientCashTransaction {
  id: string;
  reference: string;
  operationType: "DEPOSIT" | "WITHDRAWAL";
  status: string;
  amount: string;
  feeAmount: string;
  totalCustomerAmount: string;
  currencyCode: string;
  countryCode: string;
  agentReference: string;
  receiptId: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface ClientCashReceipt {
  id: string;
  reference: string;
  operationType: "DEPOSIT" | "WITHDRAWAL";
  agentReference: string;
  amount: string;
  feeAmount: string;
  total: string;
  currencyCode: string;
  status: string;
  issuedAt: string;
  verificationPayload: string;
}

type Fetcher = typeof fetch;

function cashUrl(session: ClientSession, path: string): string {
  return `${session.apiBaseUrl.replace(/\/$/, "")}${path}`;
}

function authenticatedHeaders(session: ClientSession, json = false): Record<string, string> {
  return {
    authorization: `Bearer ${session.accessToken}`,
    ...(json ? { "content-type": "application/json" } : {}),
  };
}

async function parseResponse<T>(response: Response, fallback: string): Promise<T> {
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : fallback;
    throw new Error(message);
  }
  return payload as T;
}

export function listClientCashAgents(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientCashAgentDirectory> {
  return fetcher(
    cashUrl(session, `/v1/client/cash/wallets/${encodeURIComponent(session.payerWalletId)}/agents`),
    { headers: authenticatedHeaders(session) },
  ).then((response) =>
    parseResponse<ClientCashAgentDirectory>(response, "Réseau Cash indisponible."),
  );
}

export function quoteClientCashFee(
  session: ClientSession,
  operationType: "DEPOSIT" | "WITHDRAWAL",
  amount: string,
  fetcher: Fetcher = fetch,
): Promise<ClientCashFeeQuote> {
  return fetcher(cashUrl(session, "/v1/client/cash/fee-quotes"), {
    method: "POST",
    headers: {
      ...authenticatedHeaders(session, true),
    },
    body: JSON.stringify({ walletId: session.payerWalletId, operationType, amount }),
  }).then((response) =>
    parseResponse<ClientCashFeeQuote>(response, "Devis de frais indisponible."),
  );
}

export function authorizeClientCashWithdrawal(
  session: ClientSession,
  agentReference: string,
  amount: string,
  fetcher: Fetcher = fetch,
): Promise<ClientCashWithdrawalAuthorization> {
  return fetcher(cashUrl(session, "/v1/client/cash/withdrawal-authorizations"), {
    method: "POST",
    headers: authenticatedHeaders(session, true),
    body: JSON.stringify({ walletId: session.payerWalletId, agentReference, amount }),
  }).then((response) =>
    parseResponse<ClientCashWithdrawalAuthorization>(
      response,
      "Autorisation de retrait impossible.",
    ),
  );
}

export function listClientCashWithdrawalAuthorizations(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientCashWithdrawalAuthorization[]> {
  return fetcher(cashUrl(session, "/v1/client/cash/withdrawal-authorizations"), {
    headers: authenticatedHeaders(session),
  }).then((response) =>
    parseResponse<ClientCashWithdrawalAuthorization[]>(response, "Autorisations indisponibles."),
  );
}

export function getClientCashWithdrawalAuthorization(
  session: ClientSession,
  authorizationId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientCashWithdrawalAuthorization> {
  return fetcher(
    cashUrl(
      session,
      `/v1/client/cash/withdrawal-authorizations/${encodeURIComponent(authorizationId)}`,
    ),
    { headers: authenticatedHeaders(session) },
  ).then((response) =>
    parseResponse<ClientCashWithdrawalAuthorization>(response, "État du retrait indisponible."),
  );
}

export function cancelClientCashWithdrawalAuthorization(
  session: ClientSession,
  authorizationId: string,
  fetcher: Fetcher = fetch,
): Promise<{ authorizationId: string; status: "CANCELLED"; cancelledAt: string }> {
  return fetcher(
    cashUrl(
      session,
      `/v1/client/cash/withdrawal-authorizations/${encodeURIComponent(authorizationId)}/cancel`,
    ),
    { method: "POST", headers: authenticatedHeaders(session) },
  ).then((response) =>
    parseResponse(response, "L’autorisation de retrait n’a pas pu être annulée."),
  );
}

export function listClientCashTransactions(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientCashTransaction[]> {
  return fetcher(cashUrl(session, "/v1/client/cash/transactions"), {
    headers: authenticatedHeaders(session),
  }).then((response) =>
    parseResponse<ClientCashTransaction[]>(response, "Historique Cash indisponible."),
  );
}

export function listClientCashReceipts(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientCashReceipt[]> {
  return fetcher(cashUrl(session, "/v1/client/cash/receipts"), {
    headers: authenticatedHeaders(session),
  }).then((response) => parseResponse<ClientCashReceipt[]>(response, "Reçus Cash indisponibles."));
}

export function getClientCashReceipt(
  session: ClientSession,
  receiptId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientCashReceipt> {
  return fetcher(cashUrl(session, `/v1/client/cash/receipts/${encodeURIComponent(receiptId)}`), {
    headers: authenticatedHeaders(session),
  }).then((response) =>
    parseResponse<ClientCashReceipt>(response, "Détail du reçu Cash indisponible."),
  );
}

export function openClientCashDispute(
  session: ClientSession,
  transactionId: string,
  reason: string,
  fetcher: Fetcher = fetch,
): Promise<{ id: string; publicReference: string }> {
  return fetcher(
    cashUrl(session, `/v1/client/cash/transactions/${encodeURIComponent(transactionId)}/disputes`),
    {
      method: "POST",
      headers: authenticatedHeaders(session, true),
      body: JSON.stringify({ reason }),
    },
  ).then((response) => parseResponse(response, "Contestation Cash impossible."));
}

export function cashAmountToMinor(value: string, currencyCode: string): string {
  const normalized = value.trim().replaceAll(" ", "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) throw new Error("Saisissez un montant valide.");
  let fractionDigits: number;
  try {
    fractionDigits =
      new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: currencyCode,
      }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    fractionDigits = 2;
  }
  const [whole = "0", fraction = ""] = normalized.split(".");
  if (fraction.length > fractionDigits)
    throw new Error("Ce montant contient trop de décimales pour cette devise.");
  const scale = 10n ** BigInt(fractionDigits);
  const minor =
    BigInt(whole) * scale +
    BigInt((fraction + "0".repeat(fractionDigits)).slice(0, fractionDigits) || "0");
  if (minor <= 0n) throw new Error("Le montant doit être supérieur à zéro.");
  return minor.toString();
}
