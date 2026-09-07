import { Injectable, UnauthorizedException } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticationContext } from "../security/authenticated-request.js";
import { hasMfaAssurance } from "../security/mfa-policy.js";

@Injectable()
export class SessionAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async getSelf(authentication: AuthenticationContext) {
    const now = new Date();
    const session = await this.prisma.userSession.findFirst({
      where: {
        id: authentication.sessionId,
        userId: authentication.userId,
        status: "ACTIVE",
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: {
        authenticationAssurance: true,
        mfaVerifiedAt: true,
        expiresAt: true,
      },
    });
    if (session === null) throw new UnauthorizedException("Session is no longer active");
    const assignments = await this.prisma.roleAssignment.findMany({
      where: {
        userId: authentication.userId,
        scopeType: { in: ["GLOBAL", "SELF"] },
        revokedAt: null,
        validFrom: { lte: now },
        AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
        role: { status: "ACTIVE" },
      },
      select: {
        role: { select: { permissions: { select: { permission: { select: { code: true } } } } } },
      },
    });
    const permissions = [
      ...new Set(
        assignments.flatMap(({ role }) =>
          role.permissions.map(({ permission }) => permission.code),
        ),
      ),
    ].sort();
    return {
      authenticated: true,
      authenticationAssurance: session.authenticationAssurance,
      mfaVerified: hasMfaAssurance(session.authenticationAssurance, session.mfaVerifiedAt, now),
      mfaVerifiedAt: session.mfaVerifiedAt,
      expiresAt: session.expiresAt,
      permissions,
    };
  }
}
