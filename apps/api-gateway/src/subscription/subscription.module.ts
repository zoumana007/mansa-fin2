import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { SubscriptionController } from "./subscription.controller.js";
import { SubscriptionGovernanceController } from "./subscription-governance.controller.js";
import { SubscriptionGovernanceService } from "./subscription-governance.service.js";
import { SubscriptionService } from "./subscription.service.js";

@Module({
  controllers: [SubscriptionController, SubscriptionGovernanceController],
  providers: [SubscriptionGovernanceService, SubscriptionService, PrismaService],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
