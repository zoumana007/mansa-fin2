import { Module } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { NotificationModule } from "../notification/notification.module.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { TokenService } from "./token.service.js";
import { PasskeyController } from "./passkey.controller.js";
import { PasskeyService } from "./passkey.service.js";
import { SessionAccessController } from "./session-access.controller.js";
import { SessionAccessService } from "./session-access.service.js";
import { VerificationChallengeService } from "./verification-challenge.service.js";
import { VerificationDeliveryService } from "./verification-delivery.service.js";
import { VerificationChallengeController } from "./verification-challenge.controller.js";

@Module({
  imports: [NotificationModule],
  controllers: [
    AuthController,
    PasskeyController,
    SessionAccessController,
    VerificationChallengeController,
  ],
  providers: [
    AuthService,
    PasskeyService,
    SessionAccessService,
    VerificationChallengeService,
    VerificationDeliveryService,
    TokenService,
    PrismaService,
  ],
  exports: [TokenService],
})
export class IdentityModule {}
