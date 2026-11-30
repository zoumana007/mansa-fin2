import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { LoyaltyGovernanceController } from "./loyalty-governance.controller.js";
import { LoyaltyCampaignGovernanceController } from "./loyalty-campaign-governance.controller.js";
import { LoyaltyCampaignGovernanceService } from "./loyalty-campaign-governance.service.js";
import { LoyaltyCouponExecutionService } from "./loyalty-coupon-execution.service.js";
import { LoyaltyGovernanceService } from "./loyalty-governance.service.js";
import { LoyaltyRuleGovernanceController } from "./loyalty-rule-governance.controller.js";
import { LoyaltyRuleGovernanceService } from "./loyalty-rule-governance.service.js";
import { LoyaltyRewardExecutionService } from "./loyalty-reward-execution.service.js";
import { LoyaltyController } from "./loyalty.controller.js";
import { LoyaltyService } from "./loyalty.service.js";

@Module({
  controllers: [
    LoyaltyController,
    LoyaltyGovernanceController,
    LoyaltyRuleGovernanceController,
    LoyaltyCampaignGovernanceController,
  ],
  providers: [
    LoyaltyCampaignGovernanceService,
    LoyaltyCouponExecutionService,
    LoyaltyGovernanceService,
    LoyaltyRuleGovernanceService,
    LoyaltyRewardExecutionService,
    LoyaltyService,
    PrismaService,
  ],
})
export class LoyaltyModule {}
