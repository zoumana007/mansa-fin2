import { ConflictException, Injectable } from "@nestjs/common";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";
@Injectable()
export class TransactionCategoryService {
  constructor(private readonly prisma: PrismaService, private readonly capabilities: CapabilityDecisionService) {}
  async list(userId: string) { await this.guard(userId); return this.prisma.clientTransactionCategory.findMany({ where: { ownerUserId: userId }, orderBy: { updatedAt: "desc" } }); }
  async set(userId: string, transactionId: string, category: string) { await this.guard(userId); const transaction = await this.prisma.ledgerTransaction.findFirst({ where: { id: transactionId, createdByUserId: userId }, select: { id: true } }); if (transaction === null) throw new ConflictException("Transaction category cannot be changed"); return this.prisma.clientTransactionCategory.upsert({ where: { ownerUserId_transactionId: { ownerUserId: userId, transactionId } }, create: { ownerUserId: userId, transactionId, category: category.trim(), source: "USER" }, update: { category: category.trim(), source: "USER" } }); }
  private async guard(userId: string) { const decision = await this.capabilities.evaluateForClient(userId, "spendingAnalysis"); if (!decision.allowed || !decision.servicingEnabled) throw new ConflictException("Spending analysis is not available"); }
}
