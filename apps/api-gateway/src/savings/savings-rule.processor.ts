import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

import { SavingsService } from "./savings.service.js";

@Injectable()
export class SavingsRuleProcessor {
  private readonly logger = new Logger(SavingsRuleProcessor.name);
  constructor(private readonly savings: SavingsService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async executeDueRules() {
    try {
      await this.savings.runDueRules();
    } catch (error) {
      this.logger.error("Unable to process savings rules", error);
    }
  }
}
