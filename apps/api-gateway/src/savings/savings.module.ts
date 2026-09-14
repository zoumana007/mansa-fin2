import { Module } from "@nestjs/common";

import { CapabilityModule } from "../capability/capability.module.js";
import { PrismaService } from "../database/prisma.service.js";
import { LedgerModule } from "../ledger/ledger.module.js";
import { SavingsController } from "./savings.controller.js";
import { SavingsService } from "./savings.service.js";

@Module({
  imports: [CapabilityModule, LedgerModule],
  controllers: [SavingsController],
  providers: [SavingsService, PrismaService],
})
export class SavingsModule {}
