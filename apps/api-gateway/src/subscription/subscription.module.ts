import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { SubscriptionController } from "./subscription.controller.js";
import { SubscriptionBillingProfileController } from "./subscription-billing-profile.controller.js";
import { SubscriptionBillingProfileService } from "./subscription-billing-profile.service.js";
import { SubscriptionGovernanceController } from "./subscription-governance.controller.js";
import { SubscriptionReportingController } from "./subscription-reporting.controller.js";
import { SubscriptionReportingService } from "./subscription-reporting.service.js";
import { SubscriptionGovernanceService } from "./subscription-governance.service.js";
import { SubscriptionBillingProcessor } from "./subscription-billing.processor.js";
import { SubscriptionBillingService } from "./subscription-billing.service.js";
import { SubscriptionCollectionRecoveryService } from "./subscription-collection-recovery.service.js";
import { SubscriptionUsageService } from "./subscription-usage.service.js";
import { SubscriptionWebhookOutboxService } from "./subscription-webhook-outbox.service.js";
import { SubscriptionLifecycleService } from "./subscription-lifecycle.service.js";
import { SubscriptionService } from "./subscription.service.js";
import { SubscriptionInvoicePdfService } from "./subscription-invoice-pdf.service.js";
import { SubscriptionLegalEntityController } from "./subscription-legal-entity.controller.js";
import { SubscriptionLegalEntityService } from "./subscription-legal-entity.service.js";
import { SubscriptionCreditNoteController } from "./subscription-credit-note.controller.js";
import { SubscriptionCreditNoteService } from "./subscription-credit-note.service.js";

@Module({
  controllers: [
    SubscriptionController,
    SubscriptionBillingProfileController,
    SubscriptionGovernanceController,
    SubscriptionCreditNoteController,
    SubscriptionLegalEntityController,
    SubscriptionReportingController,
  ],
  providers: [
    SubscriptionBillingProcessor,
    SubscriptionBillingService,
    SubscriptionBillingProfileService,
    SubscriptionCollectionRecoveryService,
    SubscriptionCreditNoteService,
    SubscriptionGovernanceService,
    SubscriptionInvoicePdfService,
    SubscriptionLegalEntityService,
    SubscriptionLifecycleService,
    SubscriptionReportingService,
    SubscriptionService,
    SubscriptionUsageService,
    SubscriptionWebhookOutboxService,
    PrismaService,
  ],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
