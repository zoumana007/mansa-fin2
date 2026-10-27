import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../database/prisma.service.js";
import { BudgetService } from "./budget.service.js";

/** Reconciliation, not a Ledger event stream. Never executes a financial posting. */
@Injectable()
export class BudgetAlertProcessor {
  private readonly logger = new Logger(BudgetAlertProcessor.name);
  private running = false;
  constructor(
    private readonly prisma: PrismaService,
    private readonly budgets: BudgetService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE, { waitForCompletion: true })
  async execute() {
    if (process.env.MANSA_BUDGET_ALERT_SWEEP_ENABLED !== "true" || this.running) return;
    this.running = true;
    try {
      const result = await this.reconcile();
      if (result.failed > 0)
        this.logger.warn(
          `Budget alert reconciliation: ${String(result.failed)} item(s) failed; no payment was retried.`,
        );
    } catch {
      this.logger.error("Budget alert reconciliation failed; no payment was retried.");
    } finally {
      this.running = false;
    }
  }

  /** Trusted internal entry point, also used by isolated integration tests. */
  async reconcile() {
    const ceiling = await this.prisma.clientBudget.findFirst({
      where: { status: "ACTIVE" },
      orderBy: { id: "desc" },
      select: { id: true },
    });
    let processed = 0,
      failed = 0;
    if (ceiling === null) return { processed, failed };
    let after: string | undefined;
    for (;;) {
      const page = await this.prisma.clientBudget.findMany({
        where: {
          status: "ACTIVE",
          id: { lte: ceiling.id, ...(after === undefined ? {} : { gt: after }) },
        },
        orderBy: { id: "asc" },
        take: 100,
        select: { id: true, ownerUserId: true },
      });
      for (const budget of page) {
        try {
          await this.budgets.notifyBudgetUsage(budget.ownerUserId, budget.id);
          processed++;
        } catch {
          failed++;
        }
      }
      const last = page.at(-1)?.id;
      if (page.length < 100 || last === undefined) return { processed, failed };
      if (after !== undefined && last <= after)
        throw new Error("Budget reconciliation cursor did not advance");
      after = last;
    }
  }
}
