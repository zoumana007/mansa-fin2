import type { ClientSpendingCategoryTotal } from "./transaction-categories";

export function sumSpendingByCurrency(rows: readonly ClientSpendingCategoryTotal[]) {
  const totals = new Map<string, bigint>();
  for (const { amount, currencyCode } of rows) {
    if (!/^\d{1,39}$/.test(amount) || !/^[A-Z]{3}$/.test(currencyCode))
      throw new Error("Synthèse des dépenses invalide.");
    totals.set(currencyCode, (totals.get(currencyCode) ?? 0n) + BigInt(amount));
  }
  return [...totals].map(([currencyCode, amount]) => ({ currencyCode, amount: amount.toString() }));
}
