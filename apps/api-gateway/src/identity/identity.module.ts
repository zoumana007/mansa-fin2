import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { TokenService } from "./token.service.js";
import { PasskeyController } from "./passkey.controller.js";
import { PasskeyService } from "./passkey.service.js";

@Module({
  controllers: [AuthController, PasskeyController],
  providers: [AuthService, PasskeyService, TokenService, PrismaService],
  exports: [TokenService],
})
export class IdentityModule {}
