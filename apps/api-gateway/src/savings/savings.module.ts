import { Module } from "@nestjs/common";

import { CapabilityModule } from "../capability/capability.module.js";
import { PrismaService } from "../database/prisma.service.js";
import { LedgerModule } from "../ledger/ledger.module.js";
import { NotificationModule } from "../notification/notification.module.js";
import { SavingsController } from "./savings.controller.js";
import { SavingsService } from "./savings.service.js";
import { SavingsRuleProcessor } from "./savings-rule.processor.js";

@Module({
  imports: [CapabilityModule, LedgerModule, NotificationModule],
  controllers: [SavingsController],
  providers: [SavingsService, SavingsRuleProcessor, PrismaService],
})
export class SavingsModule {}
