import { ConflictException, Injectable } from "@nestjs/common";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class BudgetService {
  constructor(private readonly prisma: PrismaService, private readonly capabilities: CapabilityDecisionService) {}
  async list(userId: string) { await this.guard(userId, false); return this.prisma.clientBudget.findMany({ where: { ownerUserId: userId }, orderBy: { createdAt: "desc" } }); }
  async create(userId: string, input: { title: string; scope: "CATEGORY" | "PERIOD" | "MERCHANT" | "CARD" | "PROJECT" | "GROUP" | "COUNTRY"; scopeValue?: string; currencyCode: string; limitAmount: string; periodStart: string; periodEnd: string; countryCode?: string }) {
    void input.countryCode; await this.guard(userId, true); const start = new Date(input.periodStart); const end = new Date(input.periodEnd);
    if (BigInt(input.limitAmount) <= 0n || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) throw new ConflictException("Budget inputs are invalid");
    return this.prisma.clientBudget.create({ data: { ownerUserId: userId, title: input.title.trim(), scope: input.scope, ...(input.scopeValue === undefined ? {} : { scopeValue: input.scopeValue.trim() || null }), currencyCode: input.currencyCode, limitAmount: BigInt(input.limitAmount), periodStart: start, periodEnd: end } });
  }
  async updateStatus(userId: string, budgetId: string, status: "ACTIVE" | "PAUSED" | "ARCHIVED") {
    const budget = await this.prisma.clientBudget.findFirst({ where: { id: budgetId, ownerUserId: userId } });
    if (budget === null || budget.status === status || budget.status === "ARCHIVED") throw new ConflictException("Budget status cannot transition");
    await this.guard(userId, false);
    return this.prisma.clientBudget.update({ where: { id: budget.id }, data: { status } });
  }
  private async guard(userId: string, creating: boolean) { const decision = await this.capabilities.evaluateForClient(userId, "budgets"); if (!decision.allowed || (creating && !decision.newOperationsEnabled)) throw new ConflictException("Budget capability is not available"); }
}
