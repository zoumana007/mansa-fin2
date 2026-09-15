import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { JiniController } from "./jini.controller.js";
import { JiniService } from "./jini.service.js";

@Module({ controllers: [JiniController], providers: [JiniService, PrismaService] })
export class JiniModule {}
