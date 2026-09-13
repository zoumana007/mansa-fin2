export function calculateProjectPlan(target: bigint, current: bigint, months: number) {
  if (target <= 0n || current < 0n || months < 1) throw new Error("Invalid project plan");
  const remaining = target > current ? target - current : 0n;
  return { remaining: remaining.toString(), monthlyAmount: ((remaining + BigInt(months) - 1n) / BigInt(months)).toString(), months };
}
