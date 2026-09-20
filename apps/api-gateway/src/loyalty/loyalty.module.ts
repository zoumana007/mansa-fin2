import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { LoyaltyController } from "./loyalty.controller.js";
import { LoyaltyService } from "./loyalty.service.js";

@Module({
  controllers: [LoyaltyController],
  providers: [LoyaltyService, PrismaService],
})
export class LoyaltyModule {}
