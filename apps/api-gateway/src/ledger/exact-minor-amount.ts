/** Calculation contract, not a posted balance. Numerator/denominator are counts
 * of the currency's existing minor unit; no currency scale or history is changed.
 */
export interface ExactMinorAmount {
  readonly version: 1;
  readonly unit: "MINOR_UNIT";
  readonly numerator: string;
  readonly denominator: string;
}
// Resource bound on serialized integers, not a new monetary/withdrawal limit.
const digits = 78;
function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left,
    b = right;
  while (b !== 0n) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a;
}
export function exactMinorAmount(numerator: bigint, denominator = 1n): ExactMinorAmount {
  if (denominator <= 0n) throw new Error("Invalid exact amount denominator");
  const divisor = gcd(numerator, denominator);
  const n = (numerator / divisor).toString(),
    d = (denominator / divisor).toString();
  if (n.replace("-", "").length > digits || d.length > digits)
    throw new Error("Exact amount exceeds calculation encoding capacity");
  return Object.freeze({ version: 1, unit: "MINOR_UNIT", numerator: n, denominator: d });
}
export function parseExactMinorAmount(value: unknown): ExactMinorAmount {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid exact amount");
  const row = value as Record<string, unknown>;
  if (
    Object.keys(row).length !== 4 ||
    row.version !== 1 ||
    row.unit !== "MINOR_UNIT" ||
    typeof row.numerator !== "string" ||
    !/^(0|-?[1-9]\d{0,77})$/.test(row.numerator) ||
    typeof row.denominator !== "string" ||
    !/^[1-9]\d{0,77}$/.test(row.denominator)
  )
    throw new Error("Invalid exact amount encoding");
  const canonical = exactMinorAmount(BigInt(row.numerator), BigInt(row.denominator));
  if (canonical.numerator !== row.numerator || canonical.denominator !== row.denominator)
    throw new Error("Non-canonical exact amount");
  return canonical;
}
export function addExactMinorAmounts(
  left: ExactMinorAmount,
  right: ExactMinorAmount,
): ExactMinorAmount {
  const a = parseExactMinorAmount(left),
    b = parseExactMinorAmount(right);
  const ad = BigInt(a.denominator),
    bd = BigInt(b.denominator),
    common = gcd(ad, bd);
  return exactMinorAmount(
    BigInt(a.numerator) * (bd / common) + BigInt(b.numerator) * (ad / common),
    ad * (bd / common),
  );
}
export function subtractExactMinorAmounts(
  left: ExactMinorAmount,
  right: ExactMinorAmount,
): ExactMinorAmount {
  const b = parseExactMinorAmount(right);
  return addExactMinorAmounts(left, exactMinorAmount(-BigInt(b.numerator), BigInt(b.denominator)));
}
export function sumExactMinorAmounts(values: readonly ExactMinorAmount[]): ExactMinorAmount {
  return values.reduce(addExactMinorAmounts, exactMinorAmount(0n));
}
export function exactMinorUnits(value: ExactMinorAmount): string {
  const canonical = parseExactMinorAmount(value);
  if (canonical.denominator !== "1")
    throw new Error(
      "Payout allocation cannot be represented exactly by the current integer Ledger",
    );
  return canonical.numerator;
}
/** Decomposition only: whole units are not a withdrawal authorization or available balance. */
export function decomposeExactMinorAmount(value: ExactMinorAmount) {
  const canonical = parseExactMinorAmount(value),
    n = BigInt(canonical.numerator),
    d = BigInt(canonical.denominator);
  if (n < 0n) throw new Error("Negative entitlement cannot be decomposed for settlement");
  return { wholeMinorUnits: (n / d).toString(), fraction: exactMinorAmount(n % d, d) };
}
/** Pre-posting mathematical invariant only; does not authorize or persist entries. */
export function assertExactMinorBalanced(
  entries: readonly {
    direction: "DEBIT" | "CREDIT";
    currencyCode: string;
    amount: ExactMinorAmount;
  }[],
) {
  if (entries.length < 2 || entries.length > 10_001) throw new Error("Invalid exact entry count");
  const currency = entries[0]?.currencyCode;
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency))
    throw new Error("Invalid exact currency");
  let balance = exactMinorAmount(0n);
  for (const entry of entries) {
    const amount = parseExactMinorAmount(entry.amount);
    if (
      entry.currencyCode !== currency ||
      BigInt(amount.numerator) <= 0n ||
      !["DEBIT", "CREDIT"].includes(entry.direction)
    )
      throw new Error("Invalid exact entry context");
    balance =
      entry.direction === "DEBIT"
        ? addExactMinorAmounts(balance, amount)
        : subtractExactMinorAmounts(balance, amount);
  }
  if (balance.numerator !== "0") throw new Error("Exact transaction is not balanced");
}
