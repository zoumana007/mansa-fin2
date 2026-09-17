import { Module } from "@nestjs/common";
import { CapabilityModule } from "../capability/capability.module.js";
import { PrismaService } from "../database/prisma.service.js";
import { NotificationModule } from "../notification/notification.module.js";
import { BudgetController } from "./budget.controller.js";
import { BudgetService } from "./budget.service.js";
@Module({
  imports: [CapabilityModule, NotificationModule],
  controllers: [BudgetController],
  providers: [BudgetService, PrismaService],
  exports: [BudgetService],
})
export class BudgetModule {}
