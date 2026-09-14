import { ConflictException, Injectable } from "@nestjs/common";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class BudgetService {
  constructor(private readonly prisma: PrismaService, private readonly capabilities: CapabilityDecisionService) {}
  async list(userId: string) { await this.guard(userId, false); return this.prisma.clientBudget.findMany({ where: { ownerUserId: userId }, orderBy: { createdAt: "desc" } }); }
  async create(userId: string, input: { title: string; scope: "CATEGORY" | "PERIOD" | "MERCHANT" | "CARD" | "PROJECT" | "GROUP" | "COUNTRY"; scopeValue?: string; walletId: string; currencyCode: string; limitAmount: string; periodStart: string; periodEnd: string; countryCode?: string }) {
    void input.countryCode; await this.guard(userId, true); const start = new Date(input.periodStart); const end = new Date(input.periodEnd);
    if (BigInt(input.limitAmount) <= 0n || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start || (input.scope === "CATEGORY" && (input.scopeValue?.trim() ?? "") === "")) throw new ConflictException("Budget inputs are invalid");
    const wallet = await this.prisma.wallet.findFirst({ where: { id: input.walletId, ownerUserId: userId, status: "ACTIVE" }, select: { id: true, currencyCode: true } });
    if (wallet === null || wallet.currencyCode !== input.currencyCode) throw new ConflictException("Budget wallet is not available");
    return this.prisma.clientBudget.create({ data: { ownerUserId: userId, walletId: wallet.id, title: input.title.trim(), scope: input.scope, ...(input.scopeValue === undefined ? {} : { scopeValue: input.scopeValue.trim() || null }), currencyCode: input.currencyCode, limitAmount: BigInt(input.limitAmount), periodStart: start, periodEnd: end } });
  }
  async updateStatus(userId: string, budgetId: string, status: "ACTIVE" | "PAUSED" | "ARCHIVED") {
    const budget = await this.prisma.clientBudget.findFirst({ where: { id: budgetId, ownerUserId: userId } });
    if (budget === null || budget.status === status || budget.status === "ARCHIVED") throw new ConflictException("Budget status cannot transition");
    await this.guard(userId, false);
    return this.prisma.clientBudget.update({ where: { id: budget.id }, data: { status } });
  }
  async usage(userId: string) {
    await this.guard(userId, false);
    const budgets = await this.prisma.clientBudget.findMany({ where: { ownerUserId: userId, status: { not: "ARCHIVED" } } });
    const categoryBudgets = budgets.flatMap((budget) => budget.scope === "CATEGORY" && budget.scopeValue !== null && budget.walletId !== null ? [{ ...budget, scopeValue: budget.scopeValue, walletId: budget.walletId }] : []);
    if (categoryBudgets.length === 0) return [];
    const [categories, entries] = await Promise.all([
      this.prisma.clientTransactionCategory.findMany({ where: { ownerUserId: userId }, select: { transactionId: true, category: true } }),
      this.prisma.ledgerEntry.findMany({
        where: { status: "POSTED", direction: "DEBIT", account: { wallet: { id: { in: categoryBudgets.map((budget) => budget.walletId) }, ownerUserId: userId } }, transaction: { createdByUserId: userId } },
        select: { transactionId: true, amount: true, currencyCode: true, account: { select: { wallet: { select: { id: true } } }, }, transaction: { select: { effectiveAt: true } } },
      }),
    ]);
    const categoryByTransaction = new Map(categories.map((item) => [item.transactionId, item.category]));
    return categoryBudgets.map((budget) => {
      const normalizedScope = budget.scopeValue.toLocaleLowerCase();
      let spent = 0n;
      for (const entry of entries) {
        const category = categoryByTransaction.get(entry.transactionId)?.toLocaleLowerCase();
        if (entry.account.wallet?.id === budget.walletId && entry.currencyCode === budget.currencyCode && category === normalizedScope && entry.transaction.effectiveAt >= budget.periodStart && entry.transaction.effectiveAt <= budget.periodEnd) spent += entry.amount;
      }
      return { budgetId: budget.id, limitAmount: budget.limitAmount.toString(), spentAmount: spent.toString(), remainingAmount: (budget.limitAmount > spent ? budget.limitAmount - spent : 0n).toString(), exceeded: spent > budget.limitAmount };
    });
  }
  private async guard(userId: string, creating: boolean) { const decision = await this.capabilities.evaluateForClient(userId, "budgets"); if (!decision.allowed || (creating && !decision.newOperationsEnabled)) throw new ConflictException("Budget capability is not available"); }
}
