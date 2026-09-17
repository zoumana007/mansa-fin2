import { Module } from "@nestjs/common";
import { CapabilityModule } from "../capability/capability.module.js";
import { BudgetModule } from "../budget/budget.module.js";
import { PrismaService } from "../database/prisma.service.js";
import { TransactionCategoryController } from "./transaction-category.controller.js";
import { TransactionCategoryService } from "./transaction-category.service.js";
import { AnalyticalSplitController } from "./analytical-split.controller.js";
import { AnalyticalSplitService } from "./analytical-split.service.js";
@Module({
  imports: [CapabilityModule, BudgetModule],
  controllers: [TransactionCategoryController, AnalyticalSplitController],
  providers: [TransactionCategoryService, AnalyticalSplitService, PrismaService],
})
export class TransactionCategoryModule {}
