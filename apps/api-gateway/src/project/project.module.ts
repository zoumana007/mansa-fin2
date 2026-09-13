import { Module } from "@nestjs/common";
import { CapabilityModule } from "../capability/capability.module.js";
import { PrismaService } from "../database/prisma.service.js";
import { ProjectService } from "./project.service.js";
import { ProjectController } from "./project.controller.js";
@Module({ imports: [CapabilityModule], controllers: [ProjectController], providers: [ProjectService, PrismaService], exports: [ProjectService] })
export class ProjectModule {}
