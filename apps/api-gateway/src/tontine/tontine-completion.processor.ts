import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../database/prisma.service.js";
import type { Environment } from "../config/environment.js";
import { TontineCompletionService } from "./tontine-completion.service.js";
@Injectable()
export class TontineCompletionProcessor {
  private running = false;
  private cursor: string | undefined;
  private readonly logger = new Logger(TontineCompletionProcessor.name);
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly prisma: PrismaService,
    private readonly completion: TontineCompletionService,
  ) {}
  @Cron(CronExpression.EVERY_MINUTE)
  async completeSettledCycles() {
    const actor = this.config.get("TONTINE_COMPLETION_AUTOMATION_ACTOR_ID", { infer: true });
    if (
      this.running ||
      this.config.get("TONTINE_COMPLETION_AUTOMATION_ENABLED", { infer: true }) !== true ||
      !actor
    )
      return;
    this.running = true;
    try {
      const groups = await this.prisma.tontine.findMany({
        where: {
          status: "ACTIVE",
          ...(this.cursor ? { id: { gt: this.cursor } } : {}),
          governancePolicy: { path: ["completionOperations", "mode"], equals: "AUTOMATIC" },
        },
        orderBy: { id: "asc" },
        take: 100,
        select: { id: true, publicReference: true, countryCode: true, environment: true },
      });
      this.cursor = groups.length === 100 ? groups.at(-1)?.id : undefined;
      for (const group of groups) {
        try {
          await this.completion.complete(
            actor,
            group.publicReference,
            group,
            "AUTOMATIC",
            "Automatic settled-cycle verification",
          );
        } catch {
          /* Unsettled cycles remain active. No payment or completion inferred. */
        }
      }
    } catch {
      this.logger.error("Unable to scan Tontine completion candidates");
    } finally {
      this.running = false;
    }
  }
}
