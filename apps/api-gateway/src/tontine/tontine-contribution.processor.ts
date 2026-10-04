import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class TontineContributionProcessor {
  private readonly logger = new Logger(TontineContributionProcessor.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async refreshDueContributionStates() {
    const now = new Date();
    try {
      await this.prisma.tontineContribution.updateMany({
        where: { status: "EXPECTED", round: { dueAt: { lte: now }, graceEndsAt: { gt: now } } },
        data: { status: "GRACE_PERIOD" },
      });
      await this.prisma.tontineContribution.updateMany({
        where: { status: { in: ["EXPECTED", "GRACE_PERIOD"] }, round: { graceEndsAt: { lte: now } } },
        data: { status: "LATE" },
      });
    } catch (error) {
      this.logger.error("Unable to refresh tontine contribution due states", error instanceof Error ? error.stack : undefined);
    }
  }
}
