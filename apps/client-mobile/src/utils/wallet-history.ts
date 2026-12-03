import type { WalletHistoryEntry } from "../api/wallet";
import { exactMinorAtoms } from "../api/wallet-exact";
import type { ExactMinorAmount } from "../api/wallet-exact";

export type WalletHistoryDirectionFilter = "ALL" | "CREDIT" | "DEBIT";
export type WalletHistorySort = "NEWEST" | "OLDEST" | "AMOUNT_DESC" | "AMOUNT_ASC";

export interface WalletHistoryFilters {
  direction: WalletHistoryDirectionFilter;
  operationType: string;
  periodDays: number | null;
  query: string;
  sort: WalletHistorySort;
  categories?: Readonly<Record<string, { category: string }>>;
}

export function resolveActivityEntryIntent<T extends { id: string }>(
  entryId: string | null | undefined,
  handled: string | null,
  freshEntries: readonly T[] | null,
) {
  if (entryId == null || entryId === handled || freshEntries === null) return null;
  return { entryId, entry: freshEntries.find(({ id }) => id === entryId) ?? null };
}

export function activityEntryAtOffset(
  groups: readonly { key: string; entries: readonly { id: string }[] }[],
  groupOffsets: ReadonlyMap<string, number>,
  entryOffsets: ReadonlyMap<string, number>,
  viewportTop: number,
): string | null {
  let candidate: string | null = null;
  let closest = -Infinity;
  for (const group of groups) {
    const groupTop = groupOffsets.get(group.key);
    if (groupTop === undefined) continue;
    for (const entry of group.entries) {
      const localTop = entryOffsets.get(entry.id);
      if (localTop === undefined) continue;
      const top = groupTop + localTop;
      if (top <= viewportTop && top > closest) {
        candidate = entry.id;
        closest = top;
      }
    }
  }
  return candidate;
}

interface HistoricalAmount {
  amount: string | undefined;
  currency: string;
  exact: ExactMinorAmount | undefined;
}

export function activityBalanceChanged(previous: HistoricalAmount | null, next: HistoricalAmount) {
  if (
    previous?.amount === undefined ||
    next.amount === undefined ||
    previous.currency !== next.currency
  )
    return false;
  if (!/^-?\d+$/.test(previous.amount) || !/^-?\d+$/.test(next.amount)) return false;
  const atoms = (value: string, exact: ExactMinorAmount | undefined) =>
    exact === undefined ? BigInt(value) * 10000n : exactMinorAtoms(exact);
  return atoms(previous.amount, previous.exact) !== atoms(next.amount, next.exact);
}

function asTimestamp(value: string): number {
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function asMinorAmount(value: string): bigint {
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

function searchKey(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr-FR").trim();
}

export function filterWalletHistory(
  entries: WalletHistoryEntry[],
  filters: WalletHistoryFilters,
  now = new Date(),
): WalletHistoryEntry[] {
  const needle = searchKey(filters.query);
  const cutoff =
    filters.periodDays === null ? null : now.getTime() - filters.periodDays * 86_400_000;

  return entries
    .filter((entry) => {
      if (filters.direction !== "ALL" && entry.direction !== filters.direction) return false;
      if (filters.operationType !== "ALL" && entry.transaction.type !== filters.operationType)
        return false;
      if (cutoff !== null && asTimestamp(entry.transaction.effectiveAt) < cutoff) return false;
      if (needle.length === 0) return true;
      return searchKey(
        [
          entry.label,
          entry.reference ?? "",
          entry.transaction.description,
          entry.transaction.businessReference ?? "",
          entry.transaction.type,
          entry.transaction.effectiveAt.slice(0, 10),
          filters.categories?.[entry.transaction.id]?.category ?? "",
          entry.operation?.kind ?? "",
          entry.operation?.reference ?? "",
          entry.operation?.status ?? "",
          entry.operation?.receiptReference ?? "",
          entry.currencyCode,
          entry.transaction.personalNote?.body ?? "",
          ...(entry.transaction.personalTags ?? []).map(({ tag }) => tag),
          entry.amount,
        ].join(" "),
      ).includes(needle);
    })
    .sort((left, right) => {
      if (filters.sort === "NEWEST")
        return (
          asTimestamp(right.transaction.effectiveAt) - asTimestamp(left.transaction.effectiveAt)
        );
      if (filters.sort === "OLDEST")
        return (
          asTimestamp(left.transaction.effectiveAt) - asTimestamp(right.transaction.effectiveAt)
        );
      const leftAmount =
        left.exactAmount === undefined
          ? asMinorAmount(left.amount) * 10000n
          : exactMinorAtoms(left.exactAmount);
      const rightAmount =
        right.exactAmount === undefined
          ? asMinorAmount(right.amount) * 10000n
          : exactMinorAtoms(right.exactAmount);
      const order = leftAmount > rightAmount ? 1 : leftAmount < rightAmount ? -1 : 0;
      return filters.sort === "AMOUNT_DESC" ? -order : order;
    });
}
