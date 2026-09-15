export interface AnalyticalSplitInput {
  category: string;
  amount: string;
}

/** Validate a complete analytical allocation using authoritative debit units. */
export function validateAnalyticalSplit(
  debitAmount: bigint,
  debitCurrency: string,
  requestedCurrency: string,
  lines: readonly AnalyticalSplitInput[],
): { category: string; amount: bigint }[] {
  if (debitAmount <= 0n || debitCurrency !== requestedCurrency)
    throw new Error("La devise doit correspondre à celle de la dépense.");
  if (lines.length === 0 || lines.length > 100)
    throw new Error("Indiquez entre 1 et 100 catégories.");
  const seen = new Set<string>();
  const normalized = lines.map((line) => {
    const category = line.category.normalize("NFC").trim();
    const key = category.toLocaleLowerCase("fr-FR");
    if (category.length === 0 || category.length > 80 || seen.has(key))
      throw new Error("Chaque catégorie doit être renseignée et unique.");
    seen.add(key);
    if (!/^[1-9]\d{0,18}$/.test(line.amount))
      throw new Error("Chaque montant doit être un entier positif en unités mineures.");
    return { category, amount: BigInt(line.amount) };
  });
  if (normalized.reduce((sum, line) => sum + line.amount, 0n) !== debitAmount)
    throw new Error("La répartition doit couvrir exactement le montant de la dépense.");
  return normalized;
}
