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
    return this.prisma.$transaction(async (tx) => {
      const session = await tx.userSession.findFirst({
        where: {
          id: sessionId,
          userId: authentication.userId,
          status: "ACTIVE",
          revokedAt: null,
        },
        select: {
          id: true,
          device: {
            select: { name: true, operatingSystem: true, applicationVersion: true },
          },
        },
      });
      if (session === null) throw new UnauthorizedException("Session is no longer active");
      const now = new Date();
      const revoked = await tx.userSession.updateMany({
        where: {
          id: sessionId,
          userId: authentication.userId,
          status: "ACTIVE",
          revokedAt: null,
        },
        data: { status: "REVOKED", revokedAt: now },
      });
      if (revoked.count !== 1) throw new UnauthorizedException("Session is no longer active");
      await tx.accessAudit.create({
        data: {
          actorUserId: authentication.userId,
          action: "identity.session.revoke",
          targetType: "user_session",
          targetId: sessionId,
          reason: "User requested session revocation from the security center",
          previousValue: { status: "ACTIVE", device: session.device },
          newValue: { status: "REVOKED", revokedAt: now.toISOString() },
        },
      });
      return {
        id: sessionId,
        revoked: true as const,
        current: sessionId === authentication.sessionId,
      };
    });
  }

  async revokeAllSessions(authentication: AuthenticationContext) {
    return this.prisma.$transaction(async (tx) => {
      const sessions = await tx.userSession.findMany({
        where: { userId: authentication.userId, status: "ACTIVE", revokedAt: null },
        select: { id: true },
      });
      const now = new Date();
      const revoked = await tx.userSession.updateMany({
        where: {
          userId: authentication.userId,
          status: "ACTIVE",
          revokedAt: null,
          id: { in: sessions.map(({ id }) => id) },
        },
        data: { status: "REVOKED", revokedAt: now },
      });
      await tx.accessAudit.create({
        data: {
          actorUserId: authentication.userId,
          action: "identity.session.revoke_all",
          targetType: "user",
          targetId: authentication.userId,
          reason: "User requested global logout from the security center",
          previousValue: { activeSessionIds: sessions.map(({ id }) => id) },
          newValue: { status: "REVOKED", revokedAt: now.toISOString(), count: revoked.count },
        },
      });
      return { revoked: revoked.count, current: true as const };
    });
  }
}
