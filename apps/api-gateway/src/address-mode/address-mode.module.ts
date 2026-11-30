import { Module } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import {
  AddressModeAdminController,
  AddressModeClientController,
} from "./address-mode.controller.js";
import { AddressModeService } from "./address-mode.service.js";

@Module({
  controllers: [AddressModeAdminController, AddressModeClientController],
  providers: [AddressModeService, PrismaService],
  exports: [AddressModeService],
})
export class AddressModeModule {}
