import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { PayAccessController } from "./pay-access.controller.js";
import { PayAccessService } from "./pay-access.service.js";
import { PaymentRequestController } from "./payment-request.controller.js";
import { PaymentRequestService } from "./payment-request.service.js";
import { PayOperatingContextController } from "./pay-operating-context.controller.js";
import { PayOperatingContextService } from "./pay-operating-context.service.js";
import { PayCapabilityController } from "./pay-capability.controller.js";
import { PayCapabilityService } from "./pay-capability.service.js";

@Module({
  controllers: [
    PayAccessController,
    PaymentRequestController,
    PayOperatingContextController,
    PayCapabilityController,
  ],
  providers: [
    PayAccessService,
    PaymentRequestService,
    PayOperatingContextService,
    PayCapabilityService,
    PrismaService,
  ],
  exports: [PayAccessService],
})
export class PayModule {}
