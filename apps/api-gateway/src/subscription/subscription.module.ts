import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { SubscriptionController } from "./subscription.controller.js";
import { SubscriptionGovernanceController } from "./subscription-governance.controller.js";
import { SubscriptionGovernanceService } from "./subscription-governance.service.js";
import { SubscriptionBillingProcessor } from "./subscription-billing.processor.js";
import { SubscriptionBillingService } from "./subscription-billing.service.js";
import { SubscriptionCollectionRecoveryService } from "./subscription-collection-recovery.service.js";
import { SubscriptionUsageService } from "./subscription-usage.service.js";
import { SubscriptionService } from "./subscription.service.js";

@Module({
  controllers: [SubscriptionController, SubscriptionGovernanceController],
  providers: [SubscriptionBillingProcessor, SubscriptionBillingService, SubscriptionCollectionRecoveryService, SubscriptionGovernanceService, SubscriptionService, SubscriptionUsageService, PrismaService],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
