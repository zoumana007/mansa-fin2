import {
  exactMinorAmount,
  parseExactMinorAmount,
  type ExactMinorAmount,
} from "./exact-minor-amount.js";

/** Encoding candidate for contractual basis-point entitlements, not a schema or
 * authorization to post. Existing Ledger amounts retain their original unit.
 */
export const EXACT_LEDGER_SCALE = 10_000n;
const MAX_WHOLE = 9_223_372_036_854_775_807n;

export interface ExactLedgerMagnitude {
  readonly amount: string;
  readonly fractionalAtoms: number;
}

export function decodeExactLedgerMagnitude(value: ExactLedgerMagnitude): ExactMinorAmount {
  if (
    typeof value.amount !== "string" ||
    !/^(0|[1-9]\d{0,18})$/.test(value.amount) ||
    BigInt(value.amount) > MAX_WHOLE ||
    !Number.isInteger(value.fractionalAtoms) ||
    value.fractionalAtoms < 0 ||
    value.fractionalAtoms >= Number(EXACT_LEDGER_SCALE)
  )
    throw new Error("Invalid exact Ledger magnitude");
  return exactMinorAmount(
    BigInt(value.amount) * EXACT_LEDGER_SCALE + BigInt(value.fractionalAtoms),
    EXACT_LEDGER_SCALE,
  );
}

export function encodeExactLedgerMagnitude(value: ExactMinorAmount): ExactLedgerMagnitude {
  const canonical = parseExactMinorAmount(value);
  const numerator = BigInt(canonical.numerator);
  const denominator = BigInt(canonical.denominator);
  if (numerator < 0n) throw new Error("Ledger entry magnitude cannot be negative");
  if (EXACT_LEDGER_SCALE % denominator !== 0n)
    throw new Error("Exact entitlement cannot be encoded without loss");
  const atoms = numerator * (EXACT_LEDGER_SCALE / denominator);
  const amount = atoms / EXACT_LEDGER_SCALE;
  if (amount > MAX_WHOLE) throw new Error("Exact Ledger magnitude exceeds storage capacity");
  return Object.freeze({
    amount: amount.toString(),
    fractionalAtoms: Number(atoms % EXACT_LEDGER_SCALE),
  });
}

/** Aggregate BEFORE decomposing: two half-unit credits make one full unit.
 * Callers must supply only posted entries from one account/context. This pure
 * reducer neither queries the Ledger nor substitutes for its available balance.
 */
export function calculateExactLedgerBalance(
  normalBalance: "CREDIT" | "DEBIT",
  currencyCode: string,
  entries: readonly (ExactLedgerMagnitude & {
    readonly direction: "CREDIT" | "DEBIT";
    readonly currencyCode: string;
  })[],
): ExactMinorAmount {
  if (!["CREDIT", "DEBIT"].includes(normalBalance) || !/^[A-Z]{3}$/.test(currencyCode))
    throw new Error("Invalid exact Ledger balance context");
  let atoms = 0n;
  for (const entry of entries) {
    if (entry.currencyCode !== currencyCode || !["CREDIT", "DEBIT"].includes(entry.direction))
      throw new Error("Invalid exact Ledger entry context");
    const value = decodeExactLedgerMagnitude(entry);
    if (value.numerator === "0") throw new Error("Ledger entry magnitude must be positive");
    const entryAtoms = BigInt(entry.amount) * EXACT_LEDGER_SCALE + BigInt(entry.fractionalAtoms);
    atoms += entry.direction === normalBalance ? entryAtoms : -entryAtoms;
  }
  return exactMinorAmount(atoms, EXACT_LEDGER_SCALE);
}
