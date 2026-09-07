import type { AdminAccessContext } from "../auth/access-policy";
import type { ControlSession } from "../auth/control-session";

export interface ControlLedgerAccount {
  id: string;
  publicReference: string;
  ownerType: string;
  ownerId: string | null;
  type: string;
  subtype: string | null;
  currencyCode: string;
  countryCode: string;
  environment: string;
  status: string;
  normalBalance: string;
}
export interface ControlLedgerBalance {
  accountId: string;
  currencyCode: string;
  balance: string;
  debits: string;
  credits: string;
  normalBalance: string;
}
export interface ControlLedgerEntry {
  id: string;
  transactionId: string;
  direction: string;
  amount: string;
  currencyCode: string;
  label: string;
  createdAt: string;
}
export const LEDGER_ACCESS = "ledger.account.read";
export function canReadLedger(access: AdminAccessContext): boolean {
  return access.authenticated && access.mfaVerified && access.permissions.has(LEDGER_ACCESS);
}
async function request<T>(
  session: ControlSession,
  path: string,
  fetcher: typeof fetch,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/ledger${path}`, {
    cache: "no-store",
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  if (!response.ok) throw new Error("Les données Ledger ne peuvent pas être chargées.");
  return (await response.json()) as T;
}
export function listLedgerAccounts(session: ControlSession, fetcher: typeof fetch = fetch) {
  if (!canReadLedger(session.access)) throw new Error("Consultation Ledger non autorisée.");
  return request<ControlLedgerAccount[]>(session, "/accounts", fetcher);
}
export function getLedgerBalance(
  session: ControlSession,
  accountId: string,
  fetcher: typeof fetch = fetch,
) {
  if (!canReadLedger(session.access)) throw new Error("Consultation Ledger non autorisée.");
  return request<ControlLedgerBalance>(
    session,
    `/accounts/${encodeURIComponent(accountId)}/balance`,
    fetcher,
  );
}
export function listLedgerEntries(
  session: ControlSession,
  accountId: string,
  fetcher: typeof fetch = fetch,
) {
  if (!canReadLedger(session.access)) throw new Error("Consultation Ledger non autorisée.");
  return request<ControlLedgerEntry[]>(
    session,
    `/accounts/${encodeURIComponent(accountId)}/entries`,
    fetcher,
  );
}
