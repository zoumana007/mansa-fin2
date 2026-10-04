import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { PaymentConversationController } from "./payment-conversation.controller.js";
import { PaymentConversationService } from "./payment-conversation.service.js";

@Module({
  controllers: [PaymentConversationController],
  providers: [PaymentConversationService, PrismaService],
  exports: [PaymentConversationService],
})
export class PaymentConversationModule {}
