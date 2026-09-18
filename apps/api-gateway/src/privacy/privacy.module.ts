import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { PrivacyRequestController } from "./privacy-request.controller.js";
import { PrivacyRequestService } from "./privacy-request.service.js";

@Module({
  controllers: [PrivacyRequestController],
  providers: [PrivacyRequestService, PrismaService],
})
export class PrivacyModule {}
