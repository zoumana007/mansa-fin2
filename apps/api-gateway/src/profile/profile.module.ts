import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { IdentityModule } from "../identity/identity.module.js";
import { AddressModeModule } from "../address-mode/address-mode.module.js";
import { ProfileController } from "./profile.controller.js";
import { ProfileService } from "./profile.service.js";
@Module({
  imports: [IdentityModule, AddressModeModule],
  controllers: [ProfileController],
  providers: [ProfileService, PrismaService],
})
export class ProfileModule {}
