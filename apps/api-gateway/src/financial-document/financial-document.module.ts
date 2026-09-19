import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { FinancialDocumentController } from "./financial-document.controller.js";
import { FinancialDocumentService } from "./financial-document.service.js";

@Module({
  controllers: [FinancialDocumentController],
  providers: [FinancialDocumentService, PrismaService],
})
export class FinancialDocumentModule {}
