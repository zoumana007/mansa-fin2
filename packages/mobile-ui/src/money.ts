export function formatMinorAmount(amount: string, currencyCode: string): string {
  // Do not depend on Intl in Hermes: it can be absent or incomplete in an Expo
  // preview. Mansa's local formatter must stay deterministic and lossless.
  const digits = ({
    BIF: 0, CLP: 0, DJF: 0, GNF: 0, JPY: 0, KMF: 0, KRW: 0, MGA: 0,
    PYG: 0, RWF: 0, UGX: 0, VND: 0, XAF: 0, XOF: 0, XPF: 0,
  } as Record<string, number>)[currencyCode.toUpperCase()] ?? 2;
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
