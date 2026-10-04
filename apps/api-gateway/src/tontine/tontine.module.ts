import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { NotificationModule } from "../notification/notification.module.js";
import { LedgerModule } from "../ledger/ledger.module.js";
import { TontineController } from "./tontine.controller.js";
import { TontineContributionProcessor } from "./tontine-contribution.processor.js";
import { TontineService } from "./tontine.service.js";

@Module({
  imports: [NotificationModule, LedgerModule],
  controllers: [TontineController],
  providers: [PrismaService, TontineService, TontineContributionProcessor],
})
export class TontineModule {}
