import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { NotificationModule } from "../notification/notification.module.js";
import { TontineController } from "./tontine.controller.js";
import { TontineService } from "./tontine.service.js";

@Module({
  imports: [NotificationModule],
  controllers: [TontineController],
  providers: [PrismaService, TontineService],
})
export class TontineModule {}
