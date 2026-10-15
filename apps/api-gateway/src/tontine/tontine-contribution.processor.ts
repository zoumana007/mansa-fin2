import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../database/prisma.service.js";
import { NotificationService } from "../notification/notification.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";

@Injectable()
export class TontineContributionProcessor {
  private readonly logger = new Logger(TontineContributionProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  private async *batches<T extends { id: string }>(
    read: (after: string | undefined) => Promise<T[]>,
  ) {
    let after: string | undefined;
    for (;;) {
      const rows = await read(after);
      yield rows;
      if (rows.length < 500) return;
      const next = rows.at(-1)?.id;
      if (next === undefined || next === after) return;
      after = next;
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async sendUpcomingContributionReminders() {
    const now = new Date();
    const reminderWindowEndsAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    try {
      for await (const contributions of this.batches((after) =>
        this.prisma.tontineContribution.findMany({
          where: {
            ...(after === undefined ? {} : { id: { gt: after } }),
            status: "EXPECTED",
            dueAt: { gt: now, lte: reminderWindowEndsAt },
            member: { status: "ACTIVE" },
            tontine: { status: "ACTIVE" },
          },
          select: { id: true },
          orderBy: { id: "asc" },
          take: 500,
        }),
      )) {
        for (const contribution of contributions) {
          await withSerializationRetry(() =>
            this.prisma.$transaction(
              async (database) => {
                const current = await database.tontineContribution.findFirst({
                  where: {
                    id: contribution.id,
                    status: "EXPECTED",
                    dueAt: { gt: now, lte: reminderWindowEndsAt },
                    member: { status: "ACTIVE" },
                    tontine: { status: "ACTIVE" },
                  },
                  select: {
                    publicReference: true,
                    amountDue: true,
                    member: { select: { userId: true } },
                    tontine: {
                      select: { countryCode: true, currencyCode: true, environment: true },
                    },
                  },
                });
                if (current === null) return;
                await this.notifications.createWithClient(
                  database,
                  {
                    recipientUserId: current.member.userId,
                    type: "tontine.contribution.upcoming",
                    category: "REMINDER",
                    priority: "NORMAL",
                    sensitivity: "PRIVATE",
                    title: "Cotisation Tontine à venir",
                    body: `Votre cotisation de ${current.amountDue.toString()} ${current.tontine.currencyCode} arrive à échéance dans les prochaines 24 heures.`,
                    locale: "fr-FR",
                    countryCode: current.tontine.countryCode,
                    environment: current.tontine.environment,
                    idempotencyKey: `tontine-upcoming-${current.publicReference}`,
                    source: "tontine-scheduler",
                    businessReference: current.publicReference,
                  },
                  current.member.userId,
                );
              },
              { isolationLevel: "Serializable" },
            ),
          ).catch((error: unknown) => {
            this.logger.error(
              "Unable to send a tontine contribution reminder",
              error instanceof Error ? error.stack : undefined,
            );
          });
        }
      }
    } catch (error) {
      this.logger.error(
        "Unable to send tontine contribution reminders",
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async refreshDueContributionStates() {
    const now = new Date();
    try {
      for await (const candidates of this.batches((after) =>
        this.prisma.tontineContribution.findMany({
          where: {
            ...(after === undefined ? {} : { id: { gt: after } }),
            status: { in: ["EXPECTED", "GRACE_PERIOD"] },
            member: { status: "ACTIVE" },
            tontine: { status: "ACTIVE" },
            round: { dueAt: { lte: now } },
            OR: [
              { status: "EXPECTED" },
              { round: { OR: [{ graceEndsAt: null }, { graceEndsAt: { lte: now } }] } },
            ],
          },
          select: {
            id: true,
            tontineId: true,
            publicReference: true,
            status: true,
            round: { select: { graceEndsAt: true } },
            member: { select: { userId: true } },
            tontine: { select: { countryCode: true, environment: true } },
          },
          orderBy: { id: "asc" },
          take: 500,
        }),
      )) {
        for (const contribution of candidates) {
          const target =
            contribution.round.graceEndsAt !== null && contribution.round.graceEndsAt > now
              ? "GRACE_PERIOD"
              : "LATE";
          await withSerializationRetry(() =>
            this.prisma.$transaction(
              async (database) => {
                const updated = await database.tontineContribution.updateMany({
                  where: {
                    id: contribution.id,
                    status: contribution.status,
                    member: { status: "ACTIVE", userId: contribution.member.userId },
                    tontine: { status: "ACTIVE" },
                    round: {
                      dueAt: { lte: now },
                      ...(target === "LATE"
                        ? { OR: [{ graceEndsAt: null }, { graceEndsAt: { lte: now } }] }
                        : { graceEndsAt: { gt: now } }),
                    },
                  },
                  data: { status: target },
                });
                if (updated.count !== 1) return;
                await database.tontineAudit.create({
                  data: {
                    tontineId: contribution.tontineId,
                    action: `tontine.contribution.${target.toLowerCase()}`,
                    details: {
                      contributionReference: contribution.publicReference,
                      from: contribution.status,
                      to: target,
                    },
                  },
                });
                await this.notifications.createWithClient(
                  database,
                  {
                    recipientUserId: contribution.member.userId,
                    type: `tontine.contribution.${target.toLowerCase()}`,
                    category: "REMINDER",
                    priority: target === "LATE" ? "HIGH" : "NORMAL",
                    sensitivity: "PRIVATE",
                    title: target === "LATE" ? "Cotisation en retard" : "Période de grâce",
                    body:
                      target === "LATE"
                        ? "Votre cotisation Tontine nécessite une régularisation."
                        : "Votre cotisation Tontine est en période de grâce.",
                    locale: "fr-FR",
                    countryCode: contribution.tontine.countryCode,
                    environment: contribution.tontine.environment,
                    idempotencyKey: `tontine-due-${target}-${contribution.publicReference}`,
                    source: "tontine-scheduler",
                    businessReference: contribution.publicReference,
                  },
                  contribution.member.userId,
                );
              },
              { isolationLevel: "Serializable" },
            ),
          ).catch((error: unknown) => {
            this.logger.error(
              "Unable to refresh a tontine contribution due state",
              error instanceof Error ? error.stack : undefined,
            );
          });
        }
      }
    } catch (error) {
      this.logger.error(
        "Unable to refresh tontine contribution due states",
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
