import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { TransactionTagController } from "./transaction-tag.controller.js";
import { TransactionTagService } from "./transaction-tag.service.js";
@Module({
  controllers: [TransactionTagController],
  providers: [TransactionTagService, PrismaService],
})
export class TransactionTagModule {}
