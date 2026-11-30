import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { KycController } from "./kyc.controller.js";
import { KycService } from "./kyc.service.js";
import { KycDocumentStorageService } from "./kyc-document-storage.service.js";
@Module({
  controllers: [KycController],
  providers: [KycService, KycDocumentStorageService, PrismaService],
})
export class KycModule {}
