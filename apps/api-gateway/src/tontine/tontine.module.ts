import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { TontineController } from "./tontine.controller.js";
import { TontineService } from "./tontine.service.js";

@Module({ controllers: [TontineController], providers: [PrismaService, TontineService] })
export class TontineModule {}
