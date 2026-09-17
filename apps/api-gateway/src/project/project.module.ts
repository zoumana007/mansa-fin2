import { Module } from "@nestjs/common";
import { CapabilityModule } from "../capability/capability.module.js";
import { PrismaService } from "../database/prisma.service.js";
import { WalletModule } from "../wallet/wallet.module.js";
import { ProjectService } from "./project.service.js";
import { ProjectController } from "./project.controller.js";
@Module({
  imports: [CapabilityModule, WalletModule],
  controllers: [ProjectController],
  providers: [ProjectService, PrismaService],
  exports: [ProjectService],
})
export class ProjectModule {}
