import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { NotificationModule } from "../notification/notification.module.js";
import { PaymentModule } from "../payment/payment.module.js";
import { PaymentConversationModule } from "../payment-conversation/payment-conversation.module.js";
import { TransferController } from "./transfer.controller.js";
import { TransferService } from "./transfer.service.js";
import { ScheduledTransferProcessor } from "./scheduled-transfer.processor.js";
import { ExpenseShareProcessor } from "./expense-share.processor.js";
import { RequestExpiryPolicyService } from "./request-expiry-policy.service.js";

@Module({
  imports: [NotificationModule, PaymentModule, PaymentConversationModule],
  controllers: [TransferController],
  providers: [
    TransferService,
    ScheduledTransferProcessor,
    ExpenseShareProcessor,
    RequestExpiryPolicyService,
    PrismaService,
  ],
})
export class TransferModule {}
