import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { MerchantController } from "./merchant.controller.js";
import { MerchantCatalogController } from "./merchant-catalog.controller.js";
import { MerchantCatalogService } from "./merchant-catalog.service.js";
import { MerchantInventoryController } from "./merchant-inventory.controller.js";
import { MerchantInventoryService } from "./merchant-inventory.service.js";
import { MerchantInventoryTransferController } from "./merchant-inventory-transfer.controller.js";
import { MerchantInventoryTransferService } from "./merchant-inventory-transfer.service.js";
import { MerchantOrderController } from "./merchant-order.controller.js";
import { MerchantOrderReturnController } from "./merchant-order-return.controller.js";
import { MerchantOrderReturnService } from "./merchant-order-return.service.js";
import { MerchantOrderService } from "./merchant-order.service.js";
import { MerchantOrderStockService } from "./merchant-order-stock.service.js";
import { MerchantService } from "./merchant.service.js";

@Module({
  controllers: [
    MerchantController,
    MerchantCatalogController,
    MerchantInventoryController,
    MerchantInventoryTransferController,
    MerchantOrderController,
    MerchantOrderReturnController,
  ],
  providers: [
    MerchantService,
    MerchantCatalogService,
    MerchantInventoryService,
    MerchantInventoryTransferService,
    MerchantOrderService,
    MerchantOrderStockService,
    MerchantOrderReturnService,
    PrismaService,
  ],
  exports: [MerchantService],
})
export class MerchantModule {}
