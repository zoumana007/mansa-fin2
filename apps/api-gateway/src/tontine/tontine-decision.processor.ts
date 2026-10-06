import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class TontineDecisionProcessor {
  private readonly logger = new Logger(TontineDecisionProcessor.name);
  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireOpenDecisions() {
    try {
      const now = new Date();
      const decisions = await this.prisma.tontineDecision.findMany({
        where: { status: "VOTING", expiresAt: { lte: now } },
        select: { id: true, tontineId: true, publicReference: true },
      });
      if (decisions.length === 0) return;
      await this.prisma.$transaction(async (database) => {
        for (const decision of decisions) {
          const expired = await database.tontineDecision.updateMany({
            where: { id: decision.id, status: "VOTING", expiresAt: { lte: now } },
            data: { status: "EXPIRED" },
          });
          if (expired.count !== 1) continue;
          await database.tontineAudit.create({
            data: { tontineId: decision.tontineId, action: "tontine.decision.expired", details: { decisionReference: decision.publicReference } },
          });
        }
      });
    } catch (error) {
      this.logger.error("Unable to expire tontine decisions", error instanceof Error ? error.stack : undefined);
    }
  }
}
