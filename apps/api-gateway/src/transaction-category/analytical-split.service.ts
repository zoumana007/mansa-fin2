import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { validateAnalyticalSplit, type AnalyticalSplitInput } from "./analytical-split-policy.js";

@Injectable()
export class AnalyticalSplitService {
  constructor(private readonly prisma: PrismaService, private readonly capabilities: CapabilityDecisionService) {}

  private async guard(ownerUserId: string) {
    const decision = await this.capabilities.evaluateForClient(ownerUserId, "spendingAnalysis");
    if (!decision.allowed || !decision.servicingEnabled)
      throw new ConflictException("Spending analysis is not available");
  }

  async read(ownerUserId: string, transactionId: string) {
    await this.guard(ownerUserId);
    return this.prisma.analyticalSplitRevision.findFirst({
      where: { ownerUserId, transactionId },
      select: { version: true, allocations: true, currencyCode: true },
      orderBy: { version: "desc" },
    });
  }

  async replace(ownerUserId: string, transactionId: string, currencyCode: string, lines: readonly AnalyticalSplitInput[], expectedVersion = 0) {
    await this.guard(ownerUserId);
    try {
      return await this.prisma.$transaction(async (database) => {
        const entries = await database.ledgerEntry.findMany({
          where: {
            transactionId, direction: "DEBIT", status: "POSTED",
            account: { wallet: { ownerUserId } },
            transaction: { status: "POSTED" },
          },
          select: { amount: true, currencyCode: true, account: { select: { wallet: { select: { id: true } } } } },
        });
        if (entries.length === 0) throw new NotFoundException("Transaction not found");
        if (new Set(entries.map((entry) => entry.account.wallet?.id)).size !== 1)
          throw new ConflictException("Multi-wallet transactions require wallet-scoped analytical allocations");
        if (entries.some((entry) => entry.currencyCode !== currencyCode))
          throw new BadRequestException("Transaction currency does not match");
        let allocations;
        try {
          allocations = validateAnalyticalSplit(
            entries.reduce((total, entry) => total + entry.amount, 0n),
            currencyCode, currencyCode, lines,
          );
        } catch (error) {
          throw new BadRequestException(error instanceof Error ? error.message : "Invalid allocation");
        }
        const latest = await database.analyticalSplitRevision.findFirst({
          where: { ownerUserId, transactionId }, orderBy: { version: "desc" },
        });
        if ((latest?.version ?? 0) !== expectedVersion)
          throw new ConflictException("Allocation changed; reload before editing");
        await database.analyticalSplitRevision.create({ data: {
          ownerUserId, transactionId, currencyCode, version: expectedVersion + 1,
          allocations: allocations.map((line) => ({ ...line, amount: line.amount.toString() })),
        } });
        await database.clientTransactionCategorySplit.deleteMany({ where: { ownerUserId, transactionId } });
        await database.clientTransactionCategorySplit.createMany({
          data: allocations.map((line) => ({ ...line, ownerUserId, transactionId, currencyCode })),
        });
        return allocations.map((line) => ({ ...line, amount: line.amount.toString(), currencyCode }));
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2034" || error.code === "P2002"))
        throw new ConflictException("Concurrent allocation update; reload and retry");
      throw error;
    }
  }
}
