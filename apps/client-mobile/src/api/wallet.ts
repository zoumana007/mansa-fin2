import type { ClientSession } from "./client-session";
import { assertExactProjection, type ExactMinorAmount } from "./wallet-exact";
export { formatWalletAmount } from "./wallet-exact";
export { formatMinorAmount } from "@mansa/mobile-ui/money";

export interface WalletBalance {
  walletId: string;
  currencyCode: string;
  accountingBalance: string;
  exactAccountingBalance?: ExactMinorAmount;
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
  exactAmount?: ExactMinorAmount;
  fractionalAtoms?: number;
  currencyCode: string;
  label: string;
  reference: string | null;
  accountingBalanceBefore?: string;
  accountingBalanceAfter?: string;
  exactAccountingBalanceBefore?: ExactMinorAmount;
  exactAccountingBalanceAfter?: ExactMinorAmount;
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
  if (balance.exactAccountingBalance !== undefined)
    assertExactProjection(balance.accountingBalance, balance.exactAccountingBalance);
  validateHistoryPrecision(history);
  return { balance, history };
}

export function validateHistoryPrecision(history: WalletHistoryEntry[]) {
  for (const entry of history) {
    if (
      entry.exactAmount === undefined &&
      ((entry.fractionalAtoms ?? 0) !== 0 ||
        entry.exactAccountingBalanceBefore !== undefined ||
        entry.exactAccountingBalanceAfter !== undefined)
    )
      throw new Error("Précision de l’historique absente.");
    if (entry.exactAmount !== undefined) {
      if (!["CREDIT", "DEBIT"].includes(entry.direction))
        throw new Error("Sens comptable invalide.");
      const amount = assertExactProjection(entry.amount, entry.exactAmount);
      if (
        entry.fractionalAtoms !== undefined &&
        (!Number.isInteger(entry.fractionalAtoms) ||
          entry.fractionalAtoms < 0 ||
          entry.fractionalAtoms > 9999 ||
          amount % 10000n !== BigInt(entry.fractionalAtoms))
      )
        throw new Error("Fraction de l’historique incohérente.");
      if (amount <= 0n) throw new Error("Opération comptable invalide.");
      if (
        entry.exactAccountingBalanceBefore !== undefined ||
        entry.exactAccountingBalanceAfter !== undefined
      ) {
        if (
          entry.exactAccountingBalanceBefore === undefined ||
          entry.exactAccountingBalanceAfter === undefined ||
          entry.accountingBalanceBefore === undefined ||
          entry.accountingBalanceAfter === undefined
        )
          throw new Error("Historique comptable incomplet.");
        const before = assertExactProjection(
          entry.accountingBalanceBefore,
          entry.exactAccountingBalanceBefore,
        );
        const after = assertExactProjection(
          entry.accountingBalanceAfter,
          entry.exactAccountingBalanceAfter,
        );
        if (after - before !== (entry.direction === "CREDIT" ? amount : -amount))
          throw new Error("Historique comptable incohérent.");
      }
    }
  }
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

export async function searchWalletAnnotations(
  session: ClientSession,
  query: string,
  cursor?: string,
  fetcher: Fetcher = fetch,
): Promise<WalletAnnotationSearchPage> {
  const parameters = [`query=${encodeURIComponent(query)}`, "limit=25"];
  if (cursor !== undefined) parameters.push(`cursor=${encodeURIComponent(cursor)}`);
  const page = await get<WalletAnnotationSearchPage>(
    session,
    `/v1/wallets/me/${encodeURIComponent(session.payerWalletId)}/history/annotations?${parameters.join("&")}`,
    fetcher,
  );
  validateHistoryPrecision(page.items);
  return page;
}
