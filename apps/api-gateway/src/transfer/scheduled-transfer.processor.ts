import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { TransferService } from "./transfer.service.js";

@Injectable()
export class ScheduledTransferProcessor {
  private readonly logger = new Logger(ScheduledTransferProcessor.name);
  constructor(private readonly transfers: TransferService) {}
  @Cron(CronExpression.EVERY_MINUTE)
  async executeDueTransfers() {
    try {
      await this.transfers.runDueScheduledTransfers();
    } catch (error) {
      this.logger.error("Unable to process scheduled transfers", error);
    }
  }
}
