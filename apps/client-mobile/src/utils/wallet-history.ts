import type { WalletHistoryEntry } from "../api/wallet";
import { exactMinorAtoms } from "../api/wallet-exact";

export type WalletHistoryDirectionFilter = "ALL" | "CREDIT" | "DEBIT";
export type WalletHistorySort = "NEWEST" | "OLDEST" | "AMOUNT_DESC" | "AMOUNT_ASC";

export interface WalletHistoryFilters {
  direction: WalletHistoryDirectionFilter;
  operationType: string;
  periodDays: number | null;
  query: string;
  sort: WalletHistorySort;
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

export function filterWalletHistory(
  entries: WalletHistoryEntry[],
  filters: WalletHistoryFilters,
  now = new Date(),
): WalletHistoryEntry[] {
  const needle = filters.query.trim().toLocaleLowerCase();
  const cutoff =
    filters.periodDays === null ? null : now.getTime() - filters.periodDays * 86_400_000;

  return entries
    .filter((entry) => {
      if (filters.direction !== "ALL" && entry.direction !== filters.direction) return false;
      if (filters.operationType !== "ALL" && entry.transaction.type !== filters.operationType)
        return false;
      if (cutoff !== null && asTimestamp(entry.transaction.effectiveAt) < cutoff) return false;
      if (needle.length === 0) return true;
      return [
        entry.label,
        entry.reference ?? "",
        entry.transaction.description,
        entry.transaction.businessReference ?? "",
        entry.transaction.personalNote?.body ?? "",
        ...(entry.transaction.personalTags ?? []).map(({ tag }) => tag),
        entry.amount,
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(needle);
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
