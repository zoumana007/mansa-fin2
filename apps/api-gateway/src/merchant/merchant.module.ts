import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { MerchantController } from "./merchant.controller.js";
import { MerchantCatalogController } from "./merchant-catalog.controller.js";
import { MerchantCatalogService } from "./merchant-catalog.service.js";
import { MerchantService } from "./merchant.service.js";

@Module({
  controllers: [MerchantController, MerchantCatalogController],
  providers: [MerchantService, MerchantCatalogService, PrismaService],
  exports: [MerchantService],
})
export class MerchantModule {}
