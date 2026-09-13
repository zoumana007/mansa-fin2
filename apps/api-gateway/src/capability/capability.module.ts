import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { CapabilityDecisionService } from "./capability-decision.service.js";

@Module({ providers: [CapabilityDecisionService, PrismaService], exports: [CapabilityDecisionService] })
export class CapabilityModule {}
