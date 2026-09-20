import { Module } from "@nestjs/common";

import { CapabilityModule } from "../capability/capability.module.js";
import { MansaPlusController } from "./mansa-plus.controller.js";
import { MansaPlusGovernanceController } from "./mansa-plus-governance.controller.js";
import { MansaPlusGovernanceService } from "./mansa-plus-governance.service.js";
import { MansaPlusService } from "./mansa-plus.service.js";
import { PrismaService } from "../database/prisma.service.js";

@Module({
  imports: [CapabilityModule],
  controllers: [MansaPlusController, MansaPlusGovernanceController],
  providers: [MansaPlusGovernanceService, MansaPlusService, PrismaService],
})
export class MansaPlusModule {}
