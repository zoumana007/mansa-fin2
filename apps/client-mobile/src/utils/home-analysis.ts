import type { ClientHomeAnalysis } from "../api/transaction-categories";

function compareAmounts(left: string, right: string) {
  const a = BigInt(left);
  const b = BigInt(right);
  return a < b ? 1 : a > b ? -1 : 0;
}

export function listHomeAnalysisCurrencies(analysis: ClientHomeAnalysis) {
  return [
    ...new Set(
      [...analysis.comparison, ...analysis.categories, ...analysis.merchants].map(
        ({ currencyCode }) => currencyCode,
      ),
    ),
  ].sort();
}

export function resolveHomeAnalysisCurrencies(
  analysis: ClientHomeAnalysis | null,
  requested: string | null,
  ...sections: readonly (readonly { currencyCode: string }[])[]
) {
  const period = analysis === null ? [] : listHomeAnalysisCurrencies(analysis);
  const choices = new Set(period);
  for (const section of sections) for (const item of section) choices.add(item.currencyCode);
  const currencies = [...choices].sort();
  return {
    currencies,
    currency:
      requested !== null && choices.has(requested) ? requested : (period[0] ?? currencies[0]),
  };
}

export function selectHomeAnalysisCurrency(analysis: ClientHomeAnalysis, currency: string) {
  const categories = analysis.categories.filter(({ currencyCode }) => currencyCode === currency);
  const total = categories.reduce((sum, { amount }) => sum + BigInt(amount), 0n);
  const rankedCategories = categories.sort(
    (a, b) => compareAmounts(a.amount, b.amount) || a.category.localeCompare(b.category),
  );
  return {
    comparison: analysis.comparison.find(({ currencyCode }) => currencyCode === currency),
    categories: rankedCategories.map((entry) => ({
      ...entry,
      // Only the visual ratio is quantized; the amount remains an exact minor-unit string.
      shareBasisPoints: total === 0n ? 0 : Number((BigInt(entry.amount) * 10_000n) / total),
    })),
    merchants: analysis.merchants
      .filter(({ currencyCode }) => currencyCode === currency)
      .sort(
        (a, b) => compareAmounts(a.amount, b.amount) || a.merchantId.localeCompare(b.merchantId),
      ),
  };
}
