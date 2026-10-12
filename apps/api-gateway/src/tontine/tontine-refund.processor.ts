import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { Environment } from "../config/environment.js";
import { PrismaService } from "../database/prisma.service.js";
import { TontineRefundSettlementService } from "./tontine-refund-settlement.service.js";

/** Deployment gate + immutable group opt-in + dedicated RBAC actor. No credentials
 * or roles are provisioned here. Core settlement owns all financial checks. */
@Injectable()
export class TontineRefundProcessor {
  private readonly logger = new Logger(TontineRefundProcessor.name);
  private running = false;
  private cursor: string | undefined;
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly prisma: PrismaService,
    private readonly settlements: TontineRefundSettlementService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async settleApprovedAutomaticRefunds() {
    if (
      this.running ||
      this.config.get("TONTINE_REFUND_AUTOMATION_ENABLED", { infer: true }) !== true
    )
      return;
    const actor = this.config.get("TONTINE_REFUND_AUTOMATION_ACTOR_ID", { infer: true });
    if (
      typeof actor !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(actor)
    )
      return;
    this.running = true;
    try {
      const schema = await this.prisma.$queryRaw<{ available: boolean }[]>`
        SELECT to_regclass('public.tontine_refund_settlements') IS NOT NULL AS available
      `;
      if (schema.length !== 1 || schema[0]?.available !== true) return;
      const rows = await this.prisma.tontineRefundInstruction.findMany({
        where: {
          ...(this.cursor === undefined ? {} : { id: { gt: this.cursor } }),
          status: "APPROVED",
          settlement: null,
          tontine: {
            governancePolicy: {
              path: ["refundOperations", "automaticExecutionEnabled"],
              equals: true,
            },
          },
        },
        select: {
          id: true,
          publicReference: true,
          tontine: { select: { publicReference: true, countryCode: true, environment: true } },
        },
        orderBy: { id: "asc" },
        take: 100,
      });
      this.cursor = rows.length === 100 ? rows.at(-1)?.id : undefined;
      for (const row of rows) {
        try {
          await this.settlements.executeAutomatic(
            actor,
            row.tontine.publicReference,
            row.publicReference,
            {
              countryCode: row.tontine.countryCode,
              environment: row.tontine.environment,
            },
          );
        } catch {
          this.logger.warn(
            `Automatic refund ${row.publicReference} not confirmed; financial reconciliation required`,
          );
        }
      }
    } catch {
      this.logger.error(
        "Unable to process automatic Tontine refunds; no payment is presumed successful",
      );
    } finally {
      this.running = false;
    }
  }
}
