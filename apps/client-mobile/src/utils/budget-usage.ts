import type { ClientBudgetUsage } from "../api/budgets";
import { exactMinorAtoms } from "../api/wallet-exact";
/** Only the decorative percentage is reduced to Number, never a monetary amount. */
export function budgetUsedPercent(usage: ClientBudgetUsage | undefined): number {
  if (usage === undefined) return 0;
  const limit = BigInt(usage.limitAmount) * 10000n;
  if (limit <= 0n) return 0;
  const spent =
    usage.exactSpentAmount === undefined
      ? BigInt(usage.spentAmount) * 10000n
      : exactMinorAtoms(usage.exactSpentAmount);
  const hundredths = spent >= limit ? 10000n : (spent * 10000n) / limit;
  return Number(hundredths) / 100;
}
