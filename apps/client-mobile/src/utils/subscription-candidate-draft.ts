import { subscriptionDateInput } from "./subscription-dates";

export function subscriptionAmountInput(amount: string, currency: string) {
  const digits =
    new Intl.NumberFormat("fr-FR", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  if (digits === 0) return amount;
  const padded = amount.padStart(digits + 1, "0");
  return `${padded.slice(0, -digits)},${padded.slice(-digits)}`;
}

export function subscriptionCandidateDraft(value: unknown) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Cette détection ne peut pas être utilisée.");
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.merchantId !== "string" ||
    typeof candidate.merchantName !== "string" ||
    candidate.merchantName.trim() === "" ||
    typeof candidate.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(candidate.currencyCode) ||
    typeof candidate.amount !== "string" ||
    !/^[1-9]\d{0,18}$/.test(candidate.amount) ||
    BigInt(candidate.amount) > 9223372036854775807n ||
    candidate.cadence !== "MONTHLY" ||
    typeof candidate.nextExpectedAt !== "string"
  )
    throw new Error("Cette détection ne peut pas être utilisée.");
  const day = candidate.nextExpectedAt.slice(0, 10);
  return {
    displayName: candidate.merchantName.trim(),
    currencyCode: candidate.currencyCode,
    amount: subscriptionAmountInput(candidate.amount, candidate.currencyCode),
    nextBillingAt: subscriptionDateInput(day) ? day : "",
  };
}
