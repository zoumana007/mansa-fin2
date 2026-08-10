export interface CashTransactionLimit {
  minimumAmount: bigint;
  maximumAmount: bigint;
}

export function isCashAmountWithinLimit(amount: bigint, rule: CashTransactionLimit): boolean {
  return amount >= rule.minimumAmount && amount <= rule.maximumAmount;
}
