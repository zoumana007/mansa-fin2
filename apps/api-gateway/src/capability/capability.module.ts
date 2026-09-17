import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { CapabilityDecisionService } from "./capability-decision.service.js";
import { CapabilityGovernanceService } from "./capability-governance.service.js";
import { CapabilityGovernanceController } from "./capability-governance.controller.js";
import { CapabilityClientController } from "./capability-client.controller.js";

@Module({
  controllers: [CapabilityClientController, CapabilityGovernanceController],
  providers: [CapabilityDecisionService, CapabilityGovernanceService, PrismaService],
  exports: [CapabilityDecisionService, CapabilityGovernanceService],
})
export class CapabilityModule {}
