import { majorAmountToMinor } from "../api/transfers";

export interface AnalyticalDraftLine {
  category: string;
  amount: string;
}

export function analyticalAmountForInput(amount: string, currencyCode: string): string {
  const digits =
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: currencyCode }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  if (!/^\d+$/.test(amount)) throw new Error("Montant enregistré invalide.");
  const padded = amount.padStart(digits + 1, "0");
  return digits === 0 ? padded : `${padded.slice(0, -digits)}.${padded.slice(-digits)}`;
}

export function analyticalDraftToAllocations(
  lines: readonly AnalyticalDraftLine[],
  currencyCode: string,
) {
  if (lines.length === 0 || lines.length > 100)
    throw new Error("Ajoutez entre 1 et 100 catégories.");
  const categories = new Set<string>();
  return lines.map((line) => {
    const category = line.category.normalize("NFC").trim();
    const key = category.toLocaleLowerCase("fr-FR");
    if (category.length === 0 || category.length > 80)
      throw new Error("Chaque catégorie doit contenir entre 1 et 80 caractères.");
    if (categories.has(key)) throw new Error("Chaque catégorie doit apparaître une seule fois.");
    categories.add(key);
    const amount = majorAmountToMinor(line.amount, currencyCode);
    if (amount === null || !/^[1-9]\d{0,18}$/.test(amount))
      throw new Error("Saisissez un montant positif valide pour chaque catégorie.");
    return { category, amount };
  });
}
