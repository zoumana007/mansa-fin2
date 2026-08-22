import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { PayAccessController } from "./pay-access.controller.js";
import { PayAccessService } from "./pay-access.service.js";
import { PaymentRequestController } from "./payment-request.controller.js";
import { PaymentRequestService } from "./payment-request.service.js";

@Module({
  controllers: [PayAccessController, PaymentRequestController],
  providers: [PayAccessService, PaymentRequestService, PrismaService],
  exports: [PayAccessService],
})
export class PayModule {}
