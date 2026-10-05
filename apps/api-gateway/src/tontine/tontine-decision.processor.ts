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
      await this.prisma.tontineDecision.updateMany({
        where: { status: "VOTING", expiresAt: { lte: new Date() } },
        data: { status: "EXPIRED" },
      });
    } catch (error) {
      this.logger.error("Unable to expire tontine decisions", error instanceof Error ? error.stack : undefined);
    }
  }
}
