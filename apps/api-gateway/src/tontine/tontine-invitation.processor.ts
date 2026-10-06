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
      const now = new Date();
      const invitations = await this.prisma.tontineInvitation.findMany({
        where: { status: "PENDING", expiresAt: { lte: now } },
        select: { id: true, tontineId: true, recipientUserId: true, publicReference: true },
      });
      if (invitations.length === 0) return;
      await this.prisma.$transaction(async (database) => {
        for (const invitation of invitations) {
          const expired = await database.tontineInvitation.updateMany({
            where: { id: invitation.id, status: "PENDING", expiresAt: { lte: now } },
            data: { status: "EXPIRED" },
          });
          if (expired.count !== 1) continue;
          await database.tontineMember.updateMany({
            where: { tontineId: invitation.tontineId, userId: invitation.recipientUserId, status: "INVITED" },
            data: { status: "REMOVED" },
          });
          await database.tontineAudit.create({
            data: { tontineId: invitation.tontineId, action: "tontine.invitation.expired", details: { invitationReference: invitation.publicReference } },
          });
        }
      });
    } catch (error) {
      this.logger.error("Unable to expire tontine invitations", error instanceof Error ? error.stack : undefined);
    }
  }
}
