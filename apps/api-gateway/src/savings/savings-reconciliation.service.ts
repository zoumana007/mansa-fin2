import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { Prisma } from "../generated/prisma/client.js";
import { confirmedSavingsMovementReplay, savingsMovementPosting } from "./savings-movement.js";

/** Read-only evidence inspection. A confirmed posting is NOT authorization to repair state. */
@Injectable()
export class SavingsReconciliationService {
  constructor(private readonly prisma: PrismaService) {}

  withdrawal(id: string) {
    return this.prisma.$transaction(
      async (database) => {
        const request = await database.clientSavingsVaultWithdrawalRequest.findUnique({
          where: { id },
          include: { vault: { include: { wallet: true } } },
        });
        if (request === null) throw new NotFoundException("Savings withdrawal not found");
        const { vault } = request;
        const destination = await database.wallet.findUnique({
          where: { id: request.destinationWalletId },
        });
        const evidence = await database.ledgerTransaction.findUnique({
          where: {
            environment_createdByUserId_idempotencyKey: {
              environment: vault.wallet.environment,
              createdByUserId: vault.ownerUserId,
              idempotencyKey: `savings:withdrawal-request:${request.id}`,
            },
          },
          include: {
            entries: { orderBy: { sequence: "asc" } },
            journal: { select: { code: true } },
          },
        });
        let proof: "ABSENT" | "MISMATCH" | "CONFIRMED" = evidence === null ? "ABSENT" : "MISMATCH";
        if (
          evidence !== null &&
          destination !== null &&
          destination.ownerType === "USER" &&
          destination.ownerId === request.requesterUserId &&
          ["MAIN", "SECONDARY"].includes(destination.type) &&
          destination.currencyCode === vault.wallet.currencyCode &&
          destination.countryCode === vault.wallet.countryCode &&
          destination.environment === vault.wallet.environment
        ) {
          try {
            confirmedSavingsMovementReplay(
              evidence,
              savingsMovementPosting(
                vault,
                destination,
                request.amount,
                `savings:withdrawal-request:${request.id}`,
                "SAVINGS_VAULT_SHARED_WITHDRAWAL",
                "Retrait approuvé du coffre partagé",
                true,
                evidence.effectiveAt,
              ),
              vault.ownerUserId,
            );
            proof = "CONFIRMED";
          } catch (error) {
            if (!(error instanceof ConflictException)) throw error;
          }
        }
        const linked = evidence !== null && request.ledgerTransactionId === evidence.id;
        const consistent =
          proof === "CONFIRMED" &&
          linked &&
          request.status === "EXECUTED" &&
          request.executedAt !== null &&
          request.decidedAt !== null;
        const noPostingExpected =
          proof === "ABSENT" &&
          request.ledgerTransactionId === null &&
          ["PENDING", "REJECTED", "CANCELLED"].includes(request.status) &&
          request.executedAt === null;
        return {
          kind: "WITHDRAWAL" as const,
          id: request.id,
          vaultId: vault.id,
          status: request.status,
          amount: request.amount.toString(),
          currencyCode: vault.wallet.currencyCode,
          proof,
          ledgerLinked: linked,
          requiresReview: !(consistent || noPostingExpected),
          canRepairAutomatically: false as const,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  ruleRun(id: string) {
    return this.prisma.$transaction(
      async (database) => {
        const run = await database.clientSavingsRuleRun.findUnique({
          where: { id },
          include: {
            rule: { include: { sourceWallet: true, vault: { include: { wallet: true } } } },
          },
        });
        if (run === null) throw new NotFoundException("Savings rule run not found");
        const { rule } = run;
        const { vault, sourceWallet } = rule;
        const key = `savings:rule:${rule.id}:${run.scheduledAt.toISOString()}`;
        const evidence = await database.ledgerTransaction.findUnique({
          where: {
            environment_createdByUserId_idempotencyKey: {
              environment: vault.wallet.environment,
              createdByUserId: vault.ownerUserId,
              idempotencyKey: key,
            },
          },
          include: {
            entries: { orderBy: { sequence: "asc" } },
            journal: { select: { code: true } },
          },
        });
        let proof: "ABSENT" | "MISMATCH" | "CONFIRMED" = evidence === null ? "ABSENT" : "MISMATCH";
        if (
          evidence !== null &&
          sourceWallet.ownerType === "USER" &&
          sourceWallet.ownerId === vault.ownerUserId &&
          ["MAIN", "SECONDARY"].includes(sourceWallet.type) &&
          sourceWallet.currencyCode === vault.wallet.currencyCode &&
          sourceWallet.countryCode === vault.wallet.countryCode &&
          sourceWallet.environment === vault.wallet.environment &&
          evidence.effectiveAt.getTime() === run.scheduledAt.getTime()
        ) {
          try {
            confirmedSavingsMovementReplay(
              evidence,
              savingsMovementPosting(
                vault,
                sourceWallet,
                rule.amount,
                key,
                "SAVINGS_VAULT_RULE_FUND",
                "Alimentation automatique du coffre",
                false,
                run.scheduledAt,
              ),
              vault.ownerUserId,
            );
            proof = "CONFIRMED";
          } catch (error) {
            if (!(error instanceof ConflictException)) throw error;
          }
        }
        const linked = evidence !== null && run.ledgerTransactionId === evidence.id;
        // A terminal rule may retain its last cursor; never infer the occurrence count from one run.
        const cursorAdvanced = rule.nextExecutionAt.getTime() > run.scheduledAt.getTime();
        const consistent =
          proof === "CONFIRMED" &&
          linked &&
          run.status === "COMPLETED" &&
          run.completedAt !== null &&
          cursorAdvanced &&
          rule.completedOccurrences > 0 &&
          run.failureCode === null;
        return {
          kind: "RULE_RUN" as const,
          id: run.id,
          ruleId: rule.id,
          vaultId: vault.id,
          status: run.status,
          scheduledAt: run.scheduledAt.toISOString(),
          amount: rule.amount.toString(),
          currencyCode: vault.wallet.currencyCode,
          proof,
          ledgerLinked: linked,
          cursorAdvanced,
          requiresReview: !consistent,
          canRepairAutomatically: false as const,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
