import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../database/prisma.service.js";
import { NotificationService } from "../notification/notification.service.js";

@Injectable()
export class TontineContributionProcessor {
  private readonly logger = new Logger(TontineContributionProcessor.name);

  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async refreshDueContributionStates() {
    const now = new Date();
    try {
      const candidates = await this.prisma.tontineContribution.findMany({
        where: { status: { in: ["EXPECTED", "GRACE_PERIOD"] }, OR: [{ status: "EXPECTED", round: { dueAt: { lte: now }, graceEndsAt: { gt: now } } }, { round: { graceEndsAt: { lte: now } } }] },
        select: { id: true, publicReference: true, status: true, round: { select: { graceEndsAt: true } }, member: { select: { userId: true } }, tontine: { select: { countryCode: true, environment: true } } },
        take: 500,
      });
      for (const contribution of candidates) {
        const target = contribution.round.graceEndsAt !== null && contribution.round.graceEndsAt <= now ? "LATE" : "GRACE_PERIOD";
        const updated = await this.prisma.tontineContribution.updateMany({ where: { id: contribution.id, status: contribution.status }, data: { status: target } });
        if (updated.count !== 1) continue;
        await this.notifications.create({ recipientUserId: contribution.member.userId, type: `tontine.contribution.${target.toLowerCase()}`, category: "REMINDER", priority: target === "LATE" ? "HIGH" : "NORMAL", sensitivity: "PRIVATE", title: target === "LATE" ? "Cotisation en retard" : "Période de grâce", body: target === "LATE" ? "Votre cotisation Tontine nécessite une régularisation." : "Votre cotisation Tontine est en période de grâce.", locale: "fr-FR", countryCode: contribution.tontine.countryCode, environment: contribution.tontine.environment, idempotencyKey: `tontine-due-${target}-${contribution.publicReference}`, source: "tontine-scheduler", businessReference: contribution.publicReference }, contribution.member.userId);
      }
    } catch (error) {
      this.logger.error("Unable to refresh tontine contribution due states", error instanceof Error ? error.stack : undefined);
    }
  }
}
