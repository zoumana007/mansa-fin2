import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { LedgerModule } from "../ledger/ledger.module.js";
import { NotificationModule } from "../notification/notification.module.js";
import { SupportModule } from "../support/support.module.js";
import { AgentController } from "./agent.controller.js";
import { AgentService } from "./agent.service.js";
import { ClientCashController } from "./client-cash.controller.js";
import { ClientCashService } from "./client-cash.service.js";

@Module({
  imports: [LedgerModule, NotificationModule, SupportModule],
  controllers: [AgentController, ClientCashController],
  providers: [AgentService, ClientCashService, PrismaService],
})
export class AgentModule {}
