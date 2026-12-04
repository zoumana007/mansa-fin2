import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { TransferService } from "./transfer.service.js";

/** Expires collection requests without treating expiry as a payment outcome. */
@Injectable()
export class ExpenseShareProcessor {
  private readonly logger = new Logger(ExpenseShareProcessor.name);

  constructor(private readonly transfers: TransferService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireDueRequests() {
    try {
      await this.transfers.expireDueExpenseShareRequests();
      await this.transfers.expireUnsentExpenseShareParts();
    } catch (error) {
      this.logger.error("Unable to expire due expense-share requests", error);
    }
  }
}
