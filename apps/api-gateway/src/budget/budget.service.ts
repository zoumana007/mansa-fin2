import { ConflictException, Injectable } from "@nestjs/common";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { NotificationService } from "../notification/notification.service.js";

export function budgetAlertThreshold(
  spentAmount: bigint,
  limitAmount: bigint,
): "EXCEEDED" | "100" | "90" | "75" | "50" | null {
  if (spentAmount > limitAmount) return "EXCEEDED";
  for (const threshold of [100n, 90n, 75n, 50n])
    if (spentAmount * 100n >= limitAmount * threshold)
      return String(threshold) as "100" | "90" | "75" | "50";
  return null;
}

@Injectable()
export class BudgetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capabilities: CapabilityDecisionService,
    private readonly notifications?: NotificationService,
  ) {}
  async list(userId: string) {
    await this.guard(userId, false);
    return this.prisma.clientBudget.findMany({
      where: { ownerUserId: userId },
      orderBy: { createdAt: "desc" },
    });
  }
  async create(
    userId: string,
    input: {
      title: string;
      scope: "CATEGORY" | "PERIOD" | "MERCHANT" | "CARD" | "PROJECT" | "GROUP" | "COUNTRY";
      scopeValue?: string;
      walletId: string;
      currencyCode: string;
      limitAmount: string;
      periodStart: string;
      periodEnd: string;
      countryCode?: string;
    },
  ) {
    void input.countryCode;
    await this.guard(userId, true);
    const start = new Date(input.periodStart);
    const end = new Date(input.periodEnd);
    if (
      BigInt(input.limitAmount) <= 0n ||
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start ||
      (input.scope === "CATEGORY" && (input.scopeValue?.trim() ?? "") === "")
    )
      throw new ConflictException("Budget inputs are invalid");
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: input.walletId, ownerUserId: userId, status: "ACTIVE" },
      select: { id: true, currencyCode: true },
    });
    if (wallet?.currencyCode !== input.currencyCode)
      throw new ConflictException("Budget wallet is not available");
    return this.prisma.clientBudget.create({
      data: {
        ownerUserId: userId,
        walletId: wallet.id,
        title: input.title.trim(),
        scope: input.scope,
        ...(input.scopeValue === undefined ? {} : { scopeValue: input.scopeValue.trim() || null }),
        currencyCode: input.currencyCode,
        limitAmount: BigInt(input.limitAmount),
        periodStart: start,
        periodEnd: end,
      },
    });
  }
  async updateStatus(userId: string, budgetId: string, status: "ACTIVE" | "PAUSED" | "ARCHIVED") {
    const budget = await this.prisma.clientBudget.findFirst({
      where: { id: budgetId, ownerUserId: userId },
    });
    if (budget === null || budget.status === status || budget.status === "ARCHIVED")
      throw new ConflictException("Budget status cannot transition");
    await this.guard(userId, false);
    return this.prisma.clientBudget.update({ where: { id: budget.id }, data: { status } });
  }
  async usage(userId: string) {
    await this.guard(userId, false);
    const budgets = await this.prisma.clientBudget.findMany({
      where: { ownerUserId: userId, status: { not: "ARCHIVED" } },
    });
    const trackableBudgets = budgets.flatMap((budget) =>
      budget.walletId === null
        ? []
        : budget.scope === "PERIOD"
          ? [{ ...budget, walletId: budget.walletId }]
          : budget.scope === "CATEGORY" && budget.scopeValue !== null
            ? [{ ...budget, walletId: budget.walletId, scopeValue: budget.scopeValue }]
            : [],
    );
    if (trackableBudgets.length === 0) return [];
    const [categories, entries, splits] = await Promise.all([
      this.prisma.clientTransactionCategory.findMany({
        where: { ownerUserId: userId },
        select: { transactionId: true, category: true },
      }),
      this.prisma.ledgerEntry.findMany({
        where: {
          status: "POSTED",
          direction: "DEBIT",
          account: { wallet: { ownerUserId: userId } },
          transaction: { status: "POSTED" },
        },
        select: {
          transactionId: true,
          amount: true,
          currencyCode: true,
          account: { select: { wallet: { select: { id: true } } } },
          transaction: { select: { effectiveAt: true } },
        },
      }),
      this.prisma.clientTransactionCategorySplit.findMany({
        where: { ownerUserId: userId },
        select: { transactionId: true, category: true, amount: true, currencyCode: true },
      }),
    ]);
    const categoryByTransaction = new Map(
      categories.map((item) => [item.transactionId, item.category]),
    );
    const groupedEntries = new Map<string, (typeof entries)[number]>();
    const walletsByTransaction = new Map<string, Set<string>>();
    for (const entry of entries) {
      const wallets = walletsByTransaction.get(entry.transactionId) ?? new Set<string>();
      if (entry.account.wallet !== null) wallets.add(entry.account.wallet.id);
      walletsByTransaction.set(entry.transactionId, wallets);
      const key = JSON.stringify([
        entry.transactionId,
        entry.account.wallet?.id,
        entry.currencyCode,
      ]);
      const previous = groupedEntries.get(key);
      groupedEntries.set(key, { ...entry, amount: (previous?.amount ?? 0n) + entry.amount });
    }
    const splitsByTransaction = new Map<string, typeof splits>();
    for (const split of splits) {
      const lines = splitsByTransaction.get(split.transactionId) ?? [];
      lines.push(split);
      splitsByTransaction.set(split.transactionId, lines);
    }
    return trackableBudgets.map((budget) => {
      const normalizedScope =
        budget.scope === "CATEGORY" ? (budget.scopeValue?.toLocaleLowerCase() ?? null) : null;
      let spent = 0n;
      for (const entry of groupedEntries.values()) {
        const category = categoryByTransaction.get(entry.transactionId)?.toLocaleLowerCase();
        if (
          entry.account.wallet?.id !== budget.walletId ||
          entry.currencyCode !== budget.currencyCode ||
          entry.transaction.effectiveAt < budget.periodStart ||
          entry.transaction.effectiveAt > budget.periodEnd
        )
          continue;
        const allocations = splitsByTransaction.get(entry.transactionId);
        if (budget.scope === "PERIOD") spent += entry.amount;
        else if (allocations !== undefined) {
          if (walletsByTransaction.get(entry.transactionId)?.size !== 1)
            throw new ConflictException(
              "Multi-wallet allocation requires reconciliation before budget calculation",
            );
          if (
            allocations.some(
              (line) => line.currencyCode !== entry.currencyCode || line.amount <= 0n,
            ) ||
            allocations.reduce((sum, line) => sum + line.amount, 0n) !== entry.amount
          )
            throw new ConflictException(
              "Analytical allocation requires reconciliation before budget calculation",
            );
          spent += allocations
            .filter(
              (line) =>
                line.category.normalize("NFC").trim().toLocaleLowerCase("fr-FR") ===
                normalizedScope,
            )
            .reduce((sum, line) => sum + line.amount, 0n);
        } else if (category === normalizedScope) spent += entry.amount;
      }
      return {
        budgetId: budget.id,
        limitAmount: budget.limitAmount.toString(),
        spentAmount: spent.toString(),
        remainingAmount: (budget.limitAmount > spent ? budget.limitAmount - spent : 0n).toString(),
        exceeded: spent > budget.limitAmount,
      };
    });
  }
  async notifyCategoryUsage(userId: string, category: string) {
    if (this.notifications === undefined) return;
    const [usage, budgets] = await Promise.all([
      this.usage(userId),
      this.prisma.clientBudget.findMany({
        where: { ownerUserId: userId, status: "ACTIVE", scope: "CATEGORY" },
        select: {
          id: true,
          title: true,
          scopeValue: true,
          wallet: { select: { countryCode: true, environment: true } },
        },
      }),
    ]);
    const usageByBudgetId = new Map(usage.map((item) => [item.budgetId, item]));
    for (const budget of budgets) {
      if (
        budget.scopeValue?.toLocaleLowerCase() !== category.trim().toLocaleLowerCase() ||
        budget.wallet === null
      )
        continue;
      const current = usageByBudgetId.get(budget.id);
      if (current === undefined) continue;
      const threshold = budgetAlertThreshold(
        BigInt(current.spentAmount),
        BigInt(current.limitAmount),
      );
      if (threshold === null) continue;
      await this.notifications.create(
        {
          recipientUserId: userId,
          type: `client.budget.${threshold === "EXCEEDED" ? "exceeded" : "threshold"}`,
          category: "REMINDER",
          priority: threshold === "EXCEEDED" || threshold === "100" ? "HIGH" : "NORMAL",
          sensitivity: "PRIVATE",
          title:
            threshold === "EXCEEDED"
              ? `Budget ${budget.title} dépassé`
              : `Budget ${budget.title} : ${threshold} % atteint`,
          body:
            threshold === "EXCEEDED"
              ? "Votre plafond de budget est dépassé."
              : "Votre budget approche de son plafond.",
          locale: "fr-FR",
          countryCode: budget.wallet.countryCode,
          environment: budget.wallet.environment,
          idempotencyKey: `budget-alert:${budget.id}:${threshold}`,
          source: "client-budget",
          businessReference: budget.id,
          metadata: { budgetId: budget.id, threshold },
        },
        userId,
      );
    }
  }
  private async guard(userId: string, creating: boolean) {
    const decision = await this.capabilities.evaluateForClient(userId, "budgets");
    if (!decision.allowed || (creating && !decision.newOperationsEnabled))
      throw new ConflictException("Budget capability is not available");
  }
}
