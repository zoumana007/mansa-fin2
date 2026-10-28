/**
 * A descriptive budget forecast only. It never creates a payment, reserves a
 * balance or authorizes a spend. Values are rational atoms so an estimate is
 * not silently rounded into a monetary fact.
 */
export type BudgetForecastState = "NOT_STARTED" | "ACTIVE" | "COMPLETE";

export interface BudgetForecastInput {
  periodStart: Date;
  periodEnd: Date;
  calculatedAt: Date;
  spentAtoms: bigint;
  limitAtoms: bigint;
}

function greatestCommonDivisor(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left;
  let b = right < 0n ? -right : right;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

function rational(numerator: bigint, denominator: bigint) {
  if (denominator <= 0n) throw new Error("Invalid forecast denominator");
  const divisor = greatestCommonDivisor(numerator, denominator);
  return {
    numerator: (numerator / divisor).toString(),
    denominator: (denominator / divisor).toString(),
  };
}

export function calculateBudgetForecast(input: BudgetForecastInput) {
  const start = BigInt(input.periodStart.getTime());
  const end = BigInt(input.periodEnd.getTime());
  const now = BigInt(input.calculatedAt.getTime());
  if (start < 0n || end < start || now < 0n || input.spentAtoms < 0n || input.limitAtoms <= 0n)
    throw new Error("Invalid budget forecast input");
  const totalMilliseconds = end - start + 1n;
  if (now < start)
    return {
      state: "NOT_STARTED" as const,
      elapsedMilliseconds: "0",
      totalMilliseconds: totalMilliseconds.toString(),
      projectedSpentAtoms: null,
      projectedDifferenceAtoms: null,
    };
  if (now > end)
    return {
      state: "COMPLETE" as const,
      elapsedMilliseconds: totalMilliseconds.toString(),
      totalMilliseconds: totalMilliseconds.toString(),
      projectedSpentAtoms: rational(input.spentAtoms, 1n),
      projectedDifferenceAtoms: rational(input.limitAtoms - input.spentAtoms, 1n),
    };
  const elapsedMilliseconds = now - start + 1n;
  return {
    state: "ACTIVE" as const,
    elapsedMilliseconds: elapsedMilliseconds.toString(),
    totalMilliseconds: totalMilliseconds.toString(),
    projectedSpentAtoms: rational(input.spentAtoms * totalMilliseconds, elapsedMilliseconds),
    projectedDifferenceAtoms: rational(
      input.limitAtoms * elapsedMilliseconds - input.spentAtoms * totalMilliseconds,
      elapsedMilliseconds,
    ),
  };
}
