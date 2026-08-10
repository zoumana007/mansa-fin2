export interface CashTransactionLimit {
  minimumAmount: bigint;
  maximumAmount: bigint;
  dailyAmountLimit?: bigint | null;
  dailyCountLimit?: number | null;
}

export interface CashDailyLimit {
  dailyAmountLimit?: bigint | null;
  dailyCountLimit?: number | null;
}

export function isCashAmountWithinLimit(amount: bigint, rule: CashTransactionLimit): boolean {
  return amount >= rule.minimumAmount && amount <= rule.maximumAmount;
}

export function canStartCashDailyUsage(amount: bigint, rule: CashDailyLimit): boolean {
  return (
    (rule.dailyAmountLimit === undefined ||
      rule.dailyAmountLimit === null ||
      amount <= rule.dailyAmountLimit) &&
    (rule.dailyCountLimit === undefined ||
      rule.dailyCountLimit === null ||
      rule.dailyCountLimit >= 1)
  );
}
