import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";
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
    receiptId?: string | null;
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

function get<T>(session: ClientSession, path: string, fetcher: Fetcher): Promise<T> {
  const runtime = { ...session };
  const authorization = `Bearer ${runtime.accessToken}`;
  return withDocumentRequestDeadline(async (signal) => {
    const url = `${walletStatementApiBaseUrl(runtime)}${path}`;
    const response = await fetcher(url, {
      headers: { authorization },
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!response.ok)
      throw new Error(
        response.status === 401
          ? "Reconnectez-vous pour consulter votre compte."
          : "Les données du compte sont indisponibles.",
      );
    return (await response.json()) as T;
  });
}

export async function getWalletSnapshot(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<WalletSnapshot> {
  const [balance, history] = await Promise.all([
    getClientWalletBalance(session, fetcher),
    getClientWalletHistory(session, fetcher),
  ]);
  return { balance, history };
}

export async function getClientWalletHistory(session: ClientSession, fetcher: Fetcher = fetch) {
  const path = `/v1/wallets/me/${encodeURIComponent(session.payerWalletId)}/history`;
  const history = await get<WalletHistoryEntry[]>(session, path, fetcher);
  validateHistoryPrecision(history);
  return history;
}

export async function getClientWalletBalance(session: ClientSession, fetcher: Fetcher = fetch) {
  const path = `/v1/wallets/me/${encodeURIComponent(session.payerWalletId)}/balance`;
  const balance = await get<WalletBalance>(session, path, fetcher);
  if (balance.exactAccountingBalance !== undefined)
    assertExactProjection(balance.accountingBalance, balance.exactAccountingBalance);
  return balance;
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
  const needle = query.trim();
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const limit = 25;
  if (needle.length < 2 || needle.length > 80 || (cursor !== undefined && !uuid.test(cursor)))
    throw new Error("Recherche dans l’historique invalide.");
  const parameters = [`query=${encodeURIComponent(needle)}`, `limit=${String(limit)}`];
  if (cursor !== undefined) parameters.push(`cursor=${encodeURIComponent(cursor)}`);
  const raw = await get<unknown>(
    session,
    `/v1/wallets/me/${encodeURIComponent(session.payerWalletId)}/history/annotations?${parameters.join("&")}`,
    fetcher,
  );
  const invalid = "La page de résultats est invalide. Relancez la recherche.";
  if (typeof raw !== "object" || raw === null || !("items" in raw) || !("nextCursor" in raw))
    throw new Error(invalid);
  const { items, nextCursor } = raw;
  if (!Array.isArray(items) || items.length > limit) throw new Error(invalid);
  const ids = new Set<string>();
  for (const item of items as unknown[]) {
    if (
      typeof item !== "object" ||
      item === null ||
      !("id" in item) ||
      typeof item.id !== "string" ||
      !uuid.test(item.id) ||
      item.id === cursor ||
      ids.has(item.id) ||
      !("transaction" in item) ||
      typeof item.transaction !== "object" ||
      item.transaction === null ||
      !("id" in item.transaction) ||
      typeof item.transaction.id !== "string"
    )
      throw new Error(invalid);
    ids.add(item.id);
  }
  if (
    nextCursor !== null &&
    (typeof nextCursor !== "string" ||
      !uuid.test(nextCursor) ||
      items.length !== limit ||
      nextCursor !== [...ids].at(-1))
  )
    throw new Error(invalid);
  const page = { items: items as WalletHistoryEntry[], nextCursor };
  validateHistoryPrecision(page.items);
  return page;
}
