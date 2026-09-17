export interface ProjectPlanInput {
  currentAmount: bigint;
  targetAmount: bigint;
  targetDate: Date;
}

/**
 * An indicative savings plan only. It intentionally has no credit, pricing or
 * eligibility semantics: a project must never look like a loan offer.
 */
export function calculateProjectPlan(input: ProjectPlanInput, now = new Date()) {
  if (input.targetAmount <= 0n || input.currentAmount < 0n || input.targetDate <= now) {
    throw new Error("Invalid project plan");
  }

  const remaining =
    input.targetAmount > input.currentAmount ? input.targetAmount - input.currentAmount : 0n;
  const remainingDays = Math.max(
    1,
    Math.ceil((input.targetDate.getTime() - now.getTime()) / 86_400_000),
  );
  const weeks = Math.max(1, Math.ceil(remainingDays / 7));
  const months = Math.max(1, Math.ceil(remainingDays / 30.4375));
  const monthlyAmount = divideAndRoundUp(remaining, BigInt(months));

  return {
    currentAmount: input.currentAmount.toString(),
    estimatedDurationDays: remainingDays,
    monthlyAmount: monthlyAmount.toString(),
    progressPercent: Math.min(
      100,
      Number((input.currentAmount * 10_000n) / input.targetAmount) / 100,
    ),
    remaining: remaining.toString(),
    scenarios: {
      acceleratedMonthlyAmount: divideAndRoundUp(
        remaining,
        BigInt(Math.max(1, months - 1)),
      ).toString(),
      standardMonthlyAmount: monthlyAmount.toString(),
    },
    targetAmount: input.targetAmount.toString(),
    targetDate: input.targetDate.toISOString(),
    weeklyAmount: divideAndRoundUp(remaining, BigInt(weeks)).toString(),
  };
}

function divideAndRoundUp(amount: bigint, periods: bigint): bigint {
  return periods === 0n ? 0n : (amount + periods - 1n) / periods;
}
