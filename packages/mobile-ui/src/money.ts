export function formatMinorAmount(amount: string, currencyCode: string): string {
  const digits =
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: currencyCode,
    }).resolvedOptions().maximumFractionDigits ?? 2;
  const negative = amount.startsWith("-");
  const unsigned = negative ? amount.slice(1) : amount;
  if (!/^\d+$/.test(unsigned)) return `${amount} ${currencyCode}`;
  const padded = unsigned.padStart(digits + 1, "0");
  const major = digits === 0 ? padded : padded.slice(0, -digits);
  const fraction = digits === 0 ? "" : `,${padded.slice(-digits)}`;
  // Hermes in the iOS preview does not support formatting BigInt values with
  // Intl.NumberFormat. Group the decimal string directly: this preserves every
  // minor unit without converting a potentially large amount to Number.
  const grouped = major.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return `${negative ? "−" : ""}${grouped}${fraction} ${currencyCode}`;
}
