import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { FinancialDocumentController } from "./financial-document.controller.js";
import { FinancialDocumentService } from "./financial-document.service.js";
import { WalletStatementController } from "./wallet-statement.controller.js";
import { WalletStatementService } from "./wallet-statement.service.js";
import { FinancialDocumentStorageService } from "./financial-document-storage.service.js";
import { WalletStatementArchiveService } from "./wallet-statement-archive.service.js";

@Module({
  controllers: [FinancialDocumentController, WalletStatementController],
  providers: [
    FinancialDocumentService,
    WalletStatementService,
    WalletStatementArchiveService,
    FinancialDocumentStorageService,
    PrismaService,
  ],
})
export class FinancialDocumentModule {}
