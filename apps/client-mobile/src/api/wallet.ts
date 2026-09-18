import type { ClientSession } from "./client-session";
export { formatMinorAmount } from "@mansa/mobile-ui/money";

export interface WalletBalance {
  walletId: string;
  currencyCode: string;
  accountingBalance: string;
  availableBalance: string;
  reservedBalance: string;
}

export interface ClientWalletContext {
  id: string;
  publicReference: string;
  currencyCode: string;
  countryCode: string;
  environment: string;
  status: string;
}

export interface WalletHistoryEntry {
  id: string;
  direction: "DEBIT" | "CREDIT";
  amount: string;
  currencyCode: string;
  label: string;
  reference: string | null;
  accountingBalanceBefore?: string;
  accountingBalanceAfter?: string;
  createdAt: string;
  operation?: {
    kind: "PAYMENT" | "TRANSFER";
    reference: string;
    status: string;
    feeAmount: string;
    receiptReference: string | null;
  } | null;
  transaction: {
    id: string;
    type: string;
    description: string;
    effectiveAt: string;
    postedAt: string | null;
    businessReference: string | null;
    personalNote?: {
      id: string;
      transactionId: string;
      body: string;
      createdAt: string;
      updatedAt: string;
    } | null;
    personalTags?: {
      id: string;
      transactionId: string;
      tag: string;
      createdAt: string;
    }[];
  };
}

export interface WalletSnapshot {
  balance: WalletBalance;
  history: WalletHistoryEntry[];
}

export interface WalletAnnotationSearchPage {
  items: WalletHistoryEntry[];
  nextCursor: string | null;
}

type Fetcher = typeof fetch;

async function get<T>(session: ClientSession, path: string, fetcher: Fetcher): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les données du wallet sont indisponibles.";
    throw new Error(message);
  }
  return payload as T;
}

export async function getWalletSnapshot(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<WalletSnapshot> {
  const walletPath = `/v1/wallets/me/${encodeURIComponent(session.payerWalletId)}`;
  const [balance, history] = await Promise.all([
    get<WalletBalance>(session, `${walletPath}/balance`, fetcher),
    get<WalletHistoryEntry[]>(session, `${walletPath}/history`, fetcher),
  ]);
  return { balance, history };
}

export function getWalletContext(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientWalletContext> {
  return get<ClientWalletContext>(
    session,
    `/v1/wallets/me/${encodeURIComponent(session.payerWalletId)}`,
    fetcher,
  );
}

export function searchWalletAnnotations(
  session: ClientSession,
  query: string,
  cursor?: string,
  fetcher: Fetcher = fetch,
): Promise<WalletAnnotationSearchPage> {
  const parameters = [`query=${encodeURIComponent(query)}`, "limit=25"];
  if (cursor !== undefined) parameters.push(`cursor=${encodeURIComponent(cursor)}`);
  return get<WalletAnnotationSearchPage>(
    session,
    `/v1/wallets/me/${encodeURIComponent(session.payerWalletId)}/history/annotations?${parameters.join("&")}`,
    fetcher,
  );
}
