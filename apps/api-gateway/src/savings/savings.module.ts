import { Module } from "@nestjs/common";

import { CapabilityModule } from "../capability/capability.module.js";
import { PrismaService } from "../database/prisma.service.js";
import { LedgerModule } from "../ledger/ledger.module.js";
import { NotificationModule } from "../notification/notification.module.js";
import { SavingsController } from "./savings.controller.js";
import { SavingsService } from "./savings.service.js";
import { SavingsRuleProcessor } from "./savings-rule.processor.js";
import { SavingsReconciliationController } from "./savings-reconciliation.controller.js";
import { SavingsReconciliationService } from "./savings-reconciliation.service.js";
import { SavingsReconciliationReviewService } from "./savings-reconciliation-review.service.js";
import { SavingsReconciliationRepairService } from "./savings-reconciliation-repair.service.js";

@Module({
  imports: [CapabilityModule, LedgerModule, NotificationModule],
  controllers: [SavingsController, SavingsReconciliationController],
  providers: [
    SavingsService,
    SavingsRuleProcessor,
    SavingsReconciliationService,
    SavingsReconciliationReviewService,
    SavingsReconciliationRepairService,
    PrismaService,
  ],
})
export class SavingsModule {}
