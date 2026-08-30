import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { MerchantController } from "./merchant.controller.js";
import { MerchantCatalogController } from "./merchant-catalog.controller.js";
import { MerchantCatalogService } from "./merchant-catalog.service.js";
import { MerchantInventoryController } from "./merchant-inventory.controller.js";
import { MerchantInventoryService } from "./merchant-inventory.service.js";
import { MerchantService } from "./merchant.service.js";

@Module({
  controllers: [MerchantController, MerchantCatalogController, MerchantInventoryController],
  providers: [MerchantService, MerchantCatalogService, MerchantInventoryService, PrismaService],
  exports: [MerchantService],
})
export class MerchantModule {}
