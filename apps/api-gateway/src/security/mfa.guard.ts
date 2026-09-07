import { ForbiddenException, Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { PrismaService } from "../database/prisma.service.js";
import { IS_PUBLIC_KEY, MFA_REQUIRED_KEY } from "./access.decorators.js";
import type { AuthenticatedRequest } from "./authenticated-request.js";
import { hasMfaAssurance } from "./mfa-policy.js";

@Injectable()
export class MfaGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const required = this.reflector.getAllAndOverride<boolean>(MFA_REQUIRED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;

    const { userId, sessionId } = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>().authentication;
    const session = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId, status: "ACTIVE", revokedAt: null },
      select: { authenticationAssurance: true, mfaVerifiedAt: true },
    });
    if (
      session === null ||
      !hasMfaAssurance(session.authenticationAssurance, session.mfaVerifiedAt)
    )
      throw new ForbiddenException("Multi-factor authentication is required");
    return true;
  }
}
