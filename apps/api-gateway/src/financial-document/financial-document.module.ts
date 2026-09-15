import { Module } from "@nestjs/common";
import { FinancialDocumentController } from "./financial-document.controller.js";
import { FinancialDocumentService } from "./financial-document.service.js";

@Module({ controllers: [FinancialDocumentController], providers: [FinancialDocumentService] })
export class FinancialDocumentModule {}
