import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class TontineInvitationProcessor {
  private readonly logger = new Logger(TontineInvitationProcessor.name);
  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expirePendingInvitations() {
    try {
      await this.prisma.tontineInvitation.updateMany({
        where: { status: "PENDING", expiresAt: { lte: new Date() } },
        data: { status: "EXPIRED" },
      });
    } catch (error) {
      this.logger.error("Unable to expire tontine invitations", error instanceof Error ? error.stack : undefined);
    }
  }
}
