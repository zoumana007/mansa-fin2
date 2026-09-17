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

  async listSessions(authentication: AuthenticationContext) {
    const now = new Date();
    const sessions = await this.prisma.userSession.findMany({
      where: {
        userId: authentication.userId,
        status: "ACTIVE",
        revokedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { lastActivityAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        lastActivityAt: true,
        expiresAt: true,
        device: {
          select: { name: true, operatingSystem: true, applicationVersion: true, lastSeenAt: true },
        },
      },
    });
    return sessions.map((session) => ({
      id: session.id,
      current: session.id === authentication.sessionId,
      createdAt: session.createdAt,
      lastActivityAt: session.lastActivityAt,
      expiresAt: session.expiresAt,
      device: session.device,
    }));
  }

  async revokeSession(sessionId: string, authentication: AuthenticationContext) {
    const revoked = await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId: authentication.userId, status: "ACTIVE", revokedAt: null },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    if (revoked.count === 0) throw new UnauthorizedException("Session is no longer active");
    return { id: sessionId, revoked: true, current: sessionId === authentication.sessionId };
  }
}
