import { decodeExactLedgerMagnitude, EXACT_LEDGER_SCALE } from "./exact-ledger-precision.js";

export interface LedgerEntryInput {
  amount: string;
  direction: "CREDIT" | "DEBIT";
  fractionalAtoms?: number;
}

/** Defensive boundary for business callers, including unexpected adapter results. */
export function isPostedLedgerResult(value: unknown): value is { id: string; status: "POSTED" } {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    "status" in value &&
    value.status === "POSTED"
  );
}

export function assertBalanced(entries: readonly LedgerEntryInput[], precisionVersion = 1): void {
  if (precisionVersion !== 1 && precisionVersion !== 2)
    throw new Error("Invalid Ledger precision version");
  if (entries.length < 2) throw new Error("A ledger transaction requires at least two entries");
  let debits = 0n;
  let credits = 0n;
  for (const entry of entries) {
    if (!["DEBIT", "CREDIT"].includes(entry.direction)) throw new Error("Invalid Ledger direction");
    const fractionalAtoms = entry.fractionalAtoms ?? 0;
    if (precisionVersion === 1 && fractionalAtoms !== 0)
      throw new Error("Fractional entries require precision version 2");
    const exact = decodeExactLedgerMagnitude({ amount: entry.amount, fractionalAtoms });
    if (exact.numerator === "0") throw new Error("Ledger amounts must be positive");
    const amount = BigInt(entry.amount) * EXACT_LEDGER_SCALE + BigInt(fractionalAtoms);
    if (entry.direction === "DEBIT") debits += amount;
    else credits += amount;
  }
  if (debits !== credits) throw new Error("Ledger transaction is not balanced");
}

export function calculateBalance(
  normalBalance: "CREDIT" | "DEBIT",
  debits: bigint,
  credits: bigint,
): bigint {
  return normalBalance === "DEBIT" ? debits - credits : credits - debits;
}
