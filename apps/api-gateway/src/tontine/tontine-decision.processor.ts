import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import { tontineSchedulerBatches } from "./tontine-scheduler-batches.js";

@Injectable()
export class TontineDecisionProcessor {
  private readonly logger = new Logger(TontineDecisionProcessor.name);
  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireOpenDecisions() {
    const now = new Date();
    try {
      for await (const rows of tontineSchedulerBatches((after) =>
        this.prisma.tontineDecision.findMany({
          where: {
            ...(after === undefined ? {} : { id: { gt: after } }),
            status: "VOTING",
            expiresAt: { lte: now },
          },
          select: { id: true, tontineId: true, publicReference: true },
          orderBy: { id: "asc" },
          take: 500,
        }),
      )) {
        for (const row of rows) {
          try {
            await withSerializationRetry(() =>
              this.prisma.$transaction(
                async (database) => {
                  const expired = await database.tontineDecision.updateMany({
                    where: {
                      id: row.id,
                      publicReference: row.publicReference,
                      status: "VOTING",
                      expiresAt: { lte: now },
                    },
                    data: { status: "EXPIRED" },
                  });
                  if (expired.count !== 1) return;

                  await database.tontineAudit.create({
                    data: {
                      tontineId: row.tontineId,
                      action: "tontine.decision.expired",
                      details: { decisionReference: row.publicReference },
                    },
                  });
                },
                { isolationLevel: "Serializable" },
              ),
            );
          } catch (error) {
            this.logger.error(
              "Unable to expire a tontine decision",
              error instanceof Error ? error.stack : undefined,
            );
          }
        }
      }
    } catch (error) {
      this.logger.error(
        "Unable to load expired tontine decisions",
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
