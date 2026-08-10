import type { ClientSession } from "./client-session";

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
  status: string;
}

export interface WalletHistoryEntry {
  id: string;
  direction: "DEBIT" | "CREDIT";
  amount: string;
  currencyCode: string;
  label: string;
  reference: string | null;
  createdAt: string;
  transaction: {
    id: string;
    type: string;
    description: string;
    effectiveAt: string;
    postedAt: string | null;
    businessReference: string | null;
  };
}

export interface WalletSnapshot {
  balance: WalletBalance;
  history: WalletHistoryEntry[];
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

export function formatMinorAmount(amount: string, currencyCode: string): string {
  const digits =
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: currencyCode,
    }).resolvedOptions().maximumFractionDigits ?? 2;
  const negative = amount.startsWith("-");
  const unsigned = negative ? amount.slice(1) : amount;
  if (!/^\d+$/.test(unsigned)) return `${amount} ${currencyCode}`;
  const padded = unsigned.padStart(digits + 1, "0");
  const major = digits === 0 ? padded : padded.slice(0, -digits);
  const fraction = digits === 0 ? "" : `,${padded.slice(-digits)}`;
  const grouped = new Intl.NumberFormat("fr-FR").format(BigInt(major));
  return `${negative ? "−" : ""}${grouped}${fraction} ${currencyCode}`;
}
