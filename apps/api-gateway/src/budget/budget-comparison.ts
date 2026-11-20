/** Historical comparison helper. Inputs are already-sourced budget usage;
 * it cannot debit, reserve, classify or alter a Ledger transaction. */
export function compareBudgetPeriods(currentAtoms: bigint, previousAtoms: bigint) {
  if (currentAtoms < 0n || previousAtoms < 0n) throw new Error("Invalid budget comparison");
  const differenceAtoms = currentAtoms - previousAtoms;
  if (previousAtoms === 0n)
    return {
      currentAtoms: currentAtoms.toString(),
      previousAtoms: previousAtoms.toString(),
      differenceAtoms: differenceAtoms.toString(),
      percentageChange: currentAtoms === 0n ? null : null,
    };
  return {
    currentAtoms: currentAtoms.toString(),
    previousAtoms: previousAtoms.toString(),
    differenceAtoms: differenceAtoms.toString(),
    // Rational percent: consumer must not convert large values through Number.
    percentageChange: {
      numerator: (differenceAtoms * 100n).toString(),
      denominator: previousAtoms.toString(),
    },
  };
}
