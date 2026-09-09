export type P2pLimitDecision = "ALLOW" | "REJECT" | "UNDER_REVIEW";

export interface P2pLimitRuleInput {
  minimumAmount: bigint;
  maximumAmount: bigint;
  minimumKycLevel: string;
}

const kycRank: Record<string, number> = { LEVEL_0: 0, LEVEL_1: 1, LEVEL_2: 2, LEVEL_3: 3 };

export function decideP2pLimit(input: {
  amount: bigint;
  kycLevel: string;
  rule: P2pLimitRuleInput;
}): P2pLimitDecision {
  if (input.amount < input.rule.minimumAmount || input.amount > input.rule.maximumAmount)
    return "REJECT";
  if ((kycRank[input.kycLevel] ?? -1) < (kycRank[input.rule.minimumKycLevel] ?? -1))
    return "UNDER_REVIEW";
  return "ALLOW";
}
