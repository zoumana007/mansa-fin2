import { Module } from "@nestjs/common";
import { CapabilityModule } from "../capability/capability.module.js";
import { BudgetModule } from "../budget/budget.module.js";
import { PrismaService } from "../database/prisma.service.js";
import { TransactionCategoryController } from "./transaction-category.controller.js";
import { TransactionCategoryService } from "./transaction-category.service.js";
@Module({ imports: [CapabilityModule, BudgetModule], controllers: [TransactionCategoryController], providers: [TransactionCategoryService, PrismaService] }) export class TransactionCategoryModule {}
