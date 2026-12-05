import { expenseActivityStatusLabel, type ExpenseActivityRow } from "../api/expense-activity";
import type { WalletHistoryEntry } from "../api/wallet";

type RecentActivityRow =
  { kind: "ledger"; value: WalletHistoryEntry } | { kind: "expense"; value: ExpenseActivityRow };

export function mergeRecentExpenseActivity(
  entries: readonly WalletHistoryEntry[],
  parts: readonly ExpenseActivityRow[],
  options: { oldest: boolean; query: string; periodDays: number | null; amountsVisible: boolean },
  now = Date.now(),
) {
  const query = options.query.trim().toLocaleLowerCase("fr-FR");
  const byLedger = new Map<string, ExpenseActivityRow>();
  const visibleLedgerIds = new Set(entries.map((entry) => entry.transaction.id));
  const rows: { row: RecentActivityRow; date: Date }[] = entries.map((entry) => ({
    row: { kind: "ledger", value: entry },
    date: new Date(entry.transaction.effectiveAt),
  }));
  for (const part of parts) {
    if (
      part.status === "PAID" &&
      part.ledgerTransactionId !== undefined &&
      visibleLedgerIds.has(part.ledgerTransactionId)
    ) {
      byLedger.set(part.ledgerTransactionId, part);
      continue;
    }
    const date = new Date(part.updatedAt);
    if (options.periodDays !== null && date.getTime() < now - options.periodDays * 86_400_000)
      continue;
    if (
      query !== "" &&
      ![
        "dépense partagée",
        expenseActivityStatusLabel(part.status),
        part.shareReference,
        options.amountsVisible ? part.amount : "",
      ].some((value) => value.toLocaleLowerCase("fr-FR").includes(query))
    )
      continue;
    rows.push({ row: { kind: "expense", value: part }, date });
  }
  rows.sort((a, b) =>
    options.oldest ? a.date.getTime() - b.date.getTime() : b.date.getTime() - a.date.getTime(),
  );
  const months = new Map<string, { key: string; label: string; rows: RecentActivityRow[] }>();
  for (const { row, date } of rows) {
    const key = `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const month = months.get(key);
    if (month !== undefined) month.rows.push(row);
    else
      months.set(key, {
        key,
        label: date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
        rows: [row],
      });
  }
  return { months: [...months.values()], byLedger };
}
