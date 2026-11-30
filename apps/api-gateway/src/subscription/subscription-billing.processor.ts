import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

import { SubscriptionBillingService } from "./subscription-billing.service.js";

@Injectable()
export class SubscriptionBillingProcessor {
  private readonly logger = new Logger(SubscriptionBillingProcessor.name);
  constructor(private readonly billing: SubscriptionBillingService) {}
  @Cron(CronExpression.EVERY_MINUTE)
  async prepareDueInvoices() {
    try {
      await this.billing.prepareDueInvoices();
    } catch (error) {
      this.logger.error("Unable to prepare due subscription invoices", error);
    }
  }
}
