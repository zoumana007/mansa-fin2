import type { ClientSpendingPeriodComparison } from "../api/transaction-categories";

const integer = (value: unknown): value is string =>
  typeof value === "string" && /^(?:0|[1-9]\d{0,77})$/u.test(value);

export function financeComparison(rows: unknown): ClientSpendingPeriodComparison[] {
  if (!Array.isArray(rows)) throw new Error("Comparaison indisponible.");
  const seen = new Set<string>();
  const entries: unknown[] = rows;
  return entries.map((entry) => {
    if (typeof entry !== "object" || entry === null) throw new Error("Comparaison indisponible.");
    const { currencyCode, currentAmount, previousAmount, averageDailyAmount, differenceAmount } =
      entry as Record<string, unknown>;
    if (
      typeof currencyCode !== "string" ||
      !/^[A-Z]{3}$/u.test(currencyCode) ||
      seen.has(currencyCode) ||
      !integer(currentAmount) ||
      !integer(previousAmount) ||
      !integer(averageDailyAmount) ||
      typeof differenceAmount !== "string" ||
      !/^-?(?:0|[1-9]\d{0,77})$/u.test(differenceAmount)
    )
      throw new Error("Comparaison indisponible.");
    seen.add(currencyCode);
    if ((BigInt(currentAmount) - BigInt(previousAmount)).toString() !== differenceAmount)
      throw new Error("Comparaison incohérente.");
    return { currencyCode, currentAmount, previousAmount, averageDailyAmount, differenceAmount };
  });
}

export function comparisonWidths(current: string, previous: string): [number, number] {
  const a = BigInt(current);
  const b = BigInt(previous);
  const max = a > b ? a : b;
  return max === 0n ? [0, 0] : [Number((a * 100n) / max), Number((b * 100n) / max)];
}
