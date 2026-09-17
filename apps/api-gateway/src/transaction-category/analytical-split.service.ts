import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { validateAnalyticalSplit, type AnalyticalSplitInput } from "./analytical-split-policy.js";

@Injectable()
export class AnalyticalSplitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capabilities: CapabilityDecisionService,
  ) {}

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

  private async debitBase(
    database: Pick<PrismaService, "ledgerEntry">,
    ownerUserId: string,
    transactionId: string,
  ) {
    const entries = await database.ledgerEntry.findMany({
      where: {
        transactionId,
        direction: "DEBIT",
        status: "POSTED",
        account: { wallet: { ownerUserId } },
        transaction: { status: "POSTED" },
      },
      select: {
        amount: true,
        currencyCode: true,
        account: { select: { wallet: { select: { id: true } } } },
      },
    });
    const first = entries[0];
    if (first === undefined) throw new NotFoundException("Transaction not found");
    if (new Set(entries.map((entry) => entry.account.wallet?.id)).size !== 1)
      throw new ConflictException(
        "Multi-wallet transactions require wallet-scoped analytical allocations",
      );
    if (entries.some((entry) => entry.currencyCode !== first.currencyCode))
      throw new ConflictException(
        "Mixed-currency transactions cannot share one analytical allocation",
      );
    return {
      baseAmount: entries.reduce((sum, entry) => sum + entry.amount, 0n),
      currencyCode: first.currencyCode,
    };
  }

  async context(ownerUserId: string, transactionId: string) {
    await this.guard(ownerUserId);
    return this.prisma.$transaction(
      async (database) => {
        const base = await this.debitBase(database, ownerUserId, transactionId);
        const revision = await database.analyticalSplitRevision.findFirst({
          where: { ownerUserId, transactionId },
          select: { version: true, allocations: true, currencyCode: true },
          orderBy: { version: "desc" },
        });
        return { ...base, baseAmount: base.baseAmount.toString(), revision };
      },
      { isolationLevel: "RepeatableRead" },
    );
  }

  async replace(
    ownerUserId: string,
    transactionId: string,
    currencyCode: string,
    lines: readonly AnalyticalSplitInput[],
    expectedVersion = 0,
  ) {
    await this.guard(ownerUserId);
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const base = await this.debitBase(database, ownerUserId, transactionId);
          if (base.currencyCode !== currencyCode)
            throw new BadRequestException("Transaction currency does not match");
          let allocations;
          try {
            allocations = validateAnalyticalSplit(
              base.baseAmount,
              base.currencyCode,
              currencyCode,
              lines,
            );
          } catch (error) {
            throw new BadRequestException(
              error instanceof Error ? error.message : "Invalid allocation",
            );
          }
          const latest = await database.analyticalSplitRevision.findFirst({
            where: { ownerUserId, transactionId },
            orderBy: { version: "desc" },
          });
          if ((latest?.version ?? 0) !== expectedVersion)
            throw new ConflictException("Allocation changed; reload before editing");
          await database.analyticalSplitRevision.create({
            data: {
              ownerUserId,
              transactionId,
              currencyCode,
              version: expectedVersion + 1,
              allocations: allocations.map((line) => ({ ...line, amount: line.amount.toString() })),
            },
          });
          await database.clientTransactionCategorySplit.deleteMany({
            where: { ownerUserId, transactionId },
          });
          await database.clientTransactionCategorySplit.createMany({
            data: allocations.map((line) => ({
              ...line,
              ownerUserId,
              transactionId,
              currencyCode,
            })),
          });
          return allocations.map((line) => ({
            ...line,
            amount: line.amount.toString(),
            currencyCode,
          }));
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error.code === "P2034" || error.code === "P2002")
      )
        throw new ConflictException("Concurrent allocation update; reload and retry");
      throw error;
    }
  }
}
