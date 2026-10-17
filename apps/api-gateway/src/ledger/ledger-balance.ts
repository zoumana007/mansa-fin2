import {
  exactLedgerAggregateAtoms,
  exactLedgerAmountFromAtoms,
  wholeLedgerUnitsFromAtoms,
  EXACT_LEDGER_SCALE,
} from "./exact-ledger-precision.js";

export const ledgerBalanceSum = { amount: true, fractionalAtoms: true } as const;
interface DirectionTotal {
  direction: string;
  _sum: { amount: bigint | null; fractionalAtoms?: number | null };
}

/** One account/context, POSTED rows only, grouped in a single database query.
 * This calculation does not authorize a payment or replace holds/KYC/limits.
 */
export function ledgerBalanceAtoms(
  groups: readonly DirectionTotal[],
  normalBalance: "CREDIT" | "DEBIT" = "CREDIT",
): bigint {
  if (!["CREDIT", "DEBIT"].includes(normalBalance))
    throw new Error("Invalid Ledger normal balance");
  const seen = new Set<string>();
  let balance = 0n;
  for (const row of groups) {
    if (!["CREDIT", "DEBIT"].includes(row.direction) || seen.has(row.direction))
      throw new Error("Invalid grouped Ledger directions");
    seen.add(row.direction);
    const atoms = exactLedgerAggregateAtoms(row._sum);
    if (atoms < 0n) throw new Error("Invalid grouped Ledger magnitude");
    balance += row.direction === normalBalance ? atoms : -atoms;
  }
  return balance;
}

export function wholeLedgerBalance(
  groups: readonly DirectionTotal[],
  normalBalance: "CREDIT" | "DEBIT" = "CREDIT",
) {
  return wholeLedgerUnitsFromAtoms(ledgerBalanceAtoms(groups, normalBalance));
}

export function exactLedgerBalance(
  groups: readonly DirectionTotal[],
  normalBalance: "CREDIT" | "DEBIT" = "CREDIT",
) {
  return exactLedgerAmountFromAtoms(ledgerBalanceAtoms(groups, normalBalance));
}

/** Existing rails accept whole minimal units: compare against the exact net
 * amount, retaining all residual atoms in the original account.
 */
export function hasSufficientExactLedgerBalance(
  groups: readonly DirectionTotal[],
  amount: bigint,
): boolean {
  return amount > 0n && ledgerBalanceAtoms(groups) >= amount * EXACT_LEDGER_SCALE;
}
