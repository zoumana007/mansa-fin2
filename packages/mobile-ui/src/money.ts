export function formatMinorAmount(
  amount: string,
  currencyCode: string,
  fractionalAtoms?: number,
): string {
  // Do not depend on Intl in Hermes: it can be absent or incomplete in an Expo
  // preview. Mansa's local formatter must stay deterministic and lossless.
  const currencyDigits =
    (
      {
        BHD: 3,
        IQD: 3,
        JOD: 3,
        KWD: 3,
        LYD: 3,
        OMR: 3,
        TND: 3,
        CLF: 4,
        UYW: 4,
        BIF: 0,
        CLP: 0,
        DJF: 0,
        GNF: 0,
        JPY: 0,
        KMF: 0,
        KRW: 0,
        MGA: 0,
        PYG: 0,
        RWF: 0,
        UGX: 0,
        VND: 0,
        XAF: 0,
        XOF: 0,
        XPF: 0,
      } as Record<string, number>
    )[currencyCode.toUpperCase()] ?? 2;
  if (
    fractionalAtoms !== undefined &&
    (!Number.isInteger(fractionalAtoms) ||
      fractionalAtoms < 0 ||
      fractionalAtoms > 9999 ||
      !/^(0|[1-9]\d*)$/.test(amount))
  )
    throw new Error("Montant exact invalide.");
  const digits = currencyDigits + (fractionalAtoms === undefined ? 0 : 4);
  const negative = amount.startsWith("-");
  const unsigned = negative ? amount.slice(1) : amount;
  if (!/^\d+$/.test(unsigned)) return `${amount} ${currencyCode}`;
  const encoded =
    fractionalAtoms === undefined ? unsigned : unsigned + String(fractionalAtoms).padStart(4, "0");
  const padded = encoded.padStart(digits + 1, "0");
  const major = digits === 0 ? padded : padded.slice(0, -digits);
  let decimals = digits === 0 ? "" : padded.slice(-digits);
  if (fractionalAtoms !== undefined)
    while (decimals.length > currencyDigits && decimals.endsWith("0"))
      decimals = decimals.slice(0, -1);
  const fraction = decimals ? `,${decimals}` : "";
  // Hermes in the iOS preview does not support formatting BigInt values with
  // Intl.NumberFormat. Group the decimal string directly: this preserves every
  // minor unit without converting a potentially large amount to Number.
  const grouped = major.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return `${negative ? "−" : ""}${grouped}${fraction} ${currencyCode}`;
}
