import { Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash } from "node:crypto";

import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { NotificationService } from "../notification/notification.service.js";
import type { AuthenticationContext } from "../security/authenticated-request.js";
import { hasMfaAssurance } from "../security/mfa-policy.js";

@Injectable()
export class SessionAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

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
      await this.createRevocationNotification(tx, authentication.userId, {
        all: false,
        idempotencyKey: this.notificationKey("security-session-revoked", sessionId),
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
      await this.createRevocationNotification(tx, authentication.userId, {
        all: true,
        count: revoked.count,
        idempotencyKey: this.notificationKey("security-sessions-revoked", authentication.sessionId),
      });
      return { revoked: revoked.count, current: true as const };
    });
  }

  private async createRevocationNotification(
    database: Prisma.TransactionClient,
    userId: string,
    input: { all: boolean; count?: number; idempotencyKey: string },
  ) {
    const context = await database.user.findUnique({
      where: { id: userId },
      select: {
        countryCode: true,
        consentRecords: {
          where: { status: "GRANTED" },
          orderBy: { capturedAt: "desc" },
          take: 1,
          select: { locale: true },
        },
        wallets: {
          where: { type: "MAIN" },
          orderBy: { createdAt: "asc" },
          take: 1,
          select: { environment: true },
        },
      },
    });
    const countryCode = context?.countryCode;
    const environment = context?.wallets[0]?.environment;
    if (countryCode === null || countryCode === undefined || environment === undefined) return;
    const locale = context?.consentRecords[0]?.locale ?? "fr-FR";
    const english = locale.startsWith("en");
    const title = input.all
      ? english
        ? "All devices signed out"
        : "Tous les appareils ont été déconnectés"
      : english
        ? "Device session revoked"
        : "Session d’appareil révoquée";
    const body = input.all
      ? english
        ? `${String(input.count ?? 0)} active MANSA session(s) were revoked. Sign in again on devices you trust.`
        : `${String(input.count ?? 0)} session(s) MANSA active(s) ont été révoquées. Reconnectez-vous uniquement sur vos appareils de confiance.`
      : english
        ? "A MANSA device session was revoked from your security center."
        : "Une session d’appareil MANSA a été révoquée depuis votre centre de sécurité.";
    await this.notifications.createWithClient(
      database,
      {
        recipientUserId: userId,
        type: input.all ? "identity.sessions.revoke_all" : "identity.session.revoke",
        category: "SECURITY",
        priority: "HIGH",
        sensitivity: "PRIVATE",
        title,
        body,
        locale,
        countryCode,
        environment,
        idempotencyKey: input.idempotencyKey,
        source: "identity-security-center",
      },
      userId,
    );
  }

  private notificationKey(prefix: string, value: string) {
    return `${prefix}:${createHash("sha256").update(value, "utf8").digest("hex")}`;
  }
}
