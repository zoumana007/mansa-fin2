import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { PayAccessController } from "./pay-access.controller.js";
import { PayAccessService } from "./pay-access.service.js";

@Module({
  controllers: [PayAccessController],
  providers: [PayAccessService, PrismaService],
  exports: [PayAccessService],
})
export class PayModule {}
