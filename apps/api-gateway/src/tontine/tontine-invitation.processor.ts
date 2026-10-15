import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import { tontineSchedulerBatches } from "./tontine-scheduler-batches.js";

@Injectable()
export class TontineInvitationProcessor {
  private readonly logger = new Logger(TontineInvitationProcessor.name);
  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expirePendingInvitations() {
    const now = new Date();
    try {
      for await (const rows of tontineSchedulerBatches((after) =>
        this.prisma.tontineInvitation.findMany({
          where: {
            ...(after === undefined ? {} : { id: { gt: after } }),
            status: "PENDING",
            expiresAt: { lte: now },
          },
          select: { id: true, tontineId: true, recipientUserId: true, publicReference: true },
          orderBy: { id: "asc" },
          take: 500,
        }),
      )) {
        for (const row of rows) {
          try {
            await withSerializationRetry(() =>
              this.prisma.$transaction(
                async (database) => {
                  const expired = await database.tontineInvitation.updateMany({
                    where: {
                      id: row.id,
                      publicReference: row.publicReference,
                      status: "PENDING",
                      expiresAt: { lte: now },
                    },
                    data: { status: "EXPIRED" },
                  });
                  if (expired.count !== 1) return;
                  await database.tontineMember.updateMany({
                    where: {
                      tontineId: row.tontineId,
                      userId: row.recipientUserId,
                      status: "INVITED",
                    },
                    data: { status: "REMOVED" },
                  });
                  await database.tontineAudit.create({
                    data: {
                      tontineId: row.tontineId,
                      action: "tontine.invitation.expired",
                      details: { invitationReference: row.publicReference },
                    },
                  });
                },
                { isolationLevel: "Serializable" },
              ),
            );
          } catch (error) {
            this.logger.error(
              "Unable to expire a tontine invitation",
              error instanceof Error ? error.stack : undefined,
            );
          }
        }
      }
    } catch (error) {
      this.logger.error(
        "Unable to load expired tontine invitations",
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
