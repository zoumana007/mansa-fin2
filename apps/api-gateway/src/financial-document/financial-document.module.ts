import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { FinancialDocumentController } from "./financial-document.controller.js";
import { FinancialDocumentService } from "./financial-document.service.js";
import { WalletStatementController } from "./wallet-statement.controller.js";
import { WalletStatementService } from "./wallet-statement.service.js";
import { FinancialDocumentStorageService } from "./financial-document-storage.service.js";
import { WalletStatementArchiveService } from "./wallet-statement-archive.service.js";
import { WalletStatementPeriodService } from "./wallet-statement-period.service.js";
import { WalletStatementPeriodController } from "./wallet-statement-period.controller.js";

@Module({
  controllers: [
    FinancialDocumentController,
    WalletStatementController,
    WalletStatementPeriodController,
  ],
  providers: [
    FinancialDocumentService,
    WalletStatementService,
    WalletStatementArchiveService,
    WalletStatementPeriodService,
    FinancialDocumentStorageService,
    PrismaService,
  ],
})
export class FinancialDocumentModule {}
