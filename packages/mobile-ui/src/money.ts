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
  const grouped = new Intl.NumberFormat("fr-FR").format(BigInt(major));
  return `${negative ? "−" : ""}${grouped}${fraction} ${currencyCode}`;
}
