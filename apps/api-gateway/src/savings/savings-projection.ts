export const savingsRuleSelection = {
  id: true,
  amount: true,
  frequency: true,
  intervalDays: true,
  nextExecutionAt: true,
  status: true,
} as const;
export const savingsWithdrawalSelection = {
  id: true,
  requesterUserId: true,
  amount: true,
  status: true,
  decisionReason: true,
  createdAt: true,
  decidedAt: true,
  executedAt: true,
} as const;

export function serializeSavingsWithdrawal(value: {
  id: string;
  requesterUserId: string;
  amount: bigint;
  status: string;
  decisionReason: string | null;
  createdAt: Date;
  decidedAt: Date | null;
  executedAt: Date | null;
}) {
  return {
    id: value.id,
    requesterUserId: value.requesterUserId,
    amount: value.amount.toString(),
    status: value.status,
    decisionReason: value.decisionReason,
    createdAt: value.createdAt,
    decidedAt: value.decidedAt,
    executedAt: value.executedAt,
  };
}
