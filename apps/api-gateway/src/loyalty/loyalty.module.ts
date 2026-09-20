import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { LoyaltyGovernanceController } from "./loyalty-governance.controller.js";
import { LoyaltyGovernanceService } from "./loyalty-governance.service.js";
import { LoyaltyController } from "./loyalty.controller.js";
import { LoyaltyService } from "./loyalty.service.js";

@Module({
  controllers: [LoyaltyController, LoyaltyGovernanceController],
  providers: [LoyaltyGovernanceService, LoyaltyService, PrismaService],
})
export class LoyaltyModule {}
