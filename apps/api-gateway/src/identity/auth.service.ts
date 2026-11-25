import { ConflictException, Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { argon2id, hash, verify } from "argon2";

import { PrismaService } from "../database/prisma.service.js";
import { NotificationService } from "../notification/notification.service.js";
import type { DeviceDto, LegalConsentDto, LoginDto, RegisterDto } from "./dto/auth.dto.js";
import { TokenService } from "./token.service.js";
import { VerificationChallengeService } from "./verification-challenge.service.js";
import { maskVerificationContact, normalizeEmailContact } from "./contact-normalization.js";

const CLIENT_SELF_SERVICE_ROLE_ID = "00000000-0000-4000-8000-00000000c001";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: 900;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly challenges: VerificationChallengeService,
    private readonly notifications?: NotificationService,
  ) {}

  async register(input: RegisterDto): Promise<AuthTokens & { userId: string }> {
    const email = input.email.trim().toLowerCase();
    // A fresh local database is used to exercise the Client UI before KYC and
    // provider integrations are connected. Keep the production wallet pending:
    // only an explicitly local development registration receives a non-funded
    // active wallet so planning features (budgets, vault setup, projects) can be
    // validated end-to-end.
    const localDevelopmentBootstrap =
      process.env.NODE_ENV === "development" && input.environment === "development";
    this.assertRequiredLegalConsents(input.legalConsents);
    this.assertProfileInput(input);
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictException("Unable to create account");
    }
    if (
      input.username &&
      (await this.prisma.userProfile.findUnique({
        where: { username: input.username },
        select: { id: true },
      }))
    ) {
      throw new ConflictException("Unable to create account");
    }
    const passwordHash = await hash(input.password, {
      type: argon2id,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });
    const expiresAt = this.refreshExpiry();
    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          countryCode: input.countryCode,
          authentication: { create: { type: "PASSWORD", secretHash: passwordHash } },
        },
      });
      if (localDevelopmentBootstrap) {
        const localKyc = await tx.kycProfile.create({
          data: {
            userId: user.id,
            countryCode: input.countryCode,
            level: "LEVEL_1",
            requestedLevel: "LEVEL_1",
            status: "APPROVED",
            providerReference: "local-development-bootstrap",
            reviewedAt: new Date(),
            decisionReason: "Local development bootstrap only",
          },
        });
        await tx.kycAudit.create({
          data: {
            profileId: localKyc.id,
            actorUserId: user.id,
            action: "kyc.local_development.bootstrap",
            reason: "Local development bootstrap only",
          },
        });
      }
      const device = await tx.userDevice.create({ data: this.deviceData(user.id, input.device) });
      if (input.firstName && input.lastName && input.username) {
        const profile = await tx.userProfile.create({
          data: {
            userId: user.id,
            mansaIdentifier: `mansa_${randomUUID().replaceAll("-", "").slice(0, 20)}`,
            username: input.username,
            firstName: input.firstName.trim(),
            lastName: input.lastName.trim(),
          },
        });
        await tx.userProfileAudit.create({
          data: {
            profileId: profile.id,
            actorUserId: user.id,
            action: "profile.create.registration",
          },
        });
      }
      await tx.roleAssignment.create({
        data: {
          userId: user.id,
          roleId: CLIENT_SELF_SERVICE_ROLE_ID,
          scopeType: "SELF",
          scopeId: user.id,
          countryCode: input.countryCode,
          environment: input.environment,
          reason: "Client registration self-service access",
          // The access guard evaluates validity with the API clock. Keep the
          // assignment on that same clock so a local database clock skew never
          // makes a newly registered client temporarily unable to open a wallet.
          validFrom: new Date(),
        },
      });
      await tx.accessAudit.create({
        data: {
          actorUserId: user.id,
          action: "client.self-service.assign.registration",
          targetType: "USER",
          targetId: user.id,
          reason: "Client registration self-service access",
          newValue: { roleCode: "CLIENT_SELF_SERVICE", scopeType: "SELF" },
        },
      });
      await tx.consentRecord.createMany({
        data: input.legalConsents.map((consent) => ({
          subjectId: user.id,
          countryCode: input.countryCode,
          purpose: consent.purpose,
          policyVersion: consent.policyVersion,
          status: "GRANTED",
          channel: "MANSA_CLIENT_MOBILE",
          locale: input.locale,
          sourceDeviceId: device.id,
          proofReference: `registration:${user.id}`,
        })),
      });
      const ledgerAccount = await tx.ledgerAccount.create({
        data: {
          publicReference: `led_acc_${randomUUID().replaceAll("-", "")}`,
          ownerType: "USER",
          ownerId: user.id,
          type: "LIABILITY",
          subtype: "WALLET_MAIN",
          currencyCode: input.currencyCode,
          countryCode: input.countryCode,
          environment: input.environment,
          normalBalance: "CREDIT",
        },
      });
      const wallet = await tx.wallet.create({
        data: {
          publicReference: `wal_${randomUUID().replaceAll("-", "")}`,
          ownerType: "USER",
          ownerId: user.id,
          ownerUserId: user.id,
          type: "MAIN",
          currencyCode: input.currencyCode,
          countryCode: input.countryCode,
          environment: input.environment,
          ledgerAccountId: ledgerAccount.id,
          ...(localDevelopmentBootstrap
            ? {
                status: "ACTIVE",
                verificationLevel: "BASIC",
                statusReason: "Local development bootstrap only",
              }
            : {}),
        },
      });
      await tx.walletAudit.create({
        data: {
          walletId: wallet.id,
          actorUserId: user.id,
          action: "wallet.create.registration",
          newValue: {
            status: wallet.status,
            type: wallet.type,
            currencyCode: wallet.currencyCode,
          },
        },
      });
      const session = await tx.userSession.create({
        data: {
          userId: user.id,
          deviceId: device.id,
          refreshTokenHash: "0".repeat(64),
          expiresAt,
          countryCode: input.countryCode,
        },
      });
      return { user, session };
    });
    return {
      userId: result.user.id,
      ...(await this.issue(result.user.id, result.session.id, input.countryCode)),
    };
  }

  async login(input: LoginDto): Promise<AuthTokens & { userId: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email.trim().toLowerCase() },
      include: { authentication: { where: { type: "PASSWORD" }, take: 1 } },
    });
    const credential = user?.authentication[0];
    if (!user || !credential || user.status === "SUSPENDED" || user.status === "CLOSED") {
      throw new UnauthorizedException("Invalid credentials");
    }
    if (user.lockedUntil && user.lockedUntil > new Date())
      throw new UnauthorizedException("Invalid credentials");
    if (!(await verify(credential.secretHash, input.password))) {
      await this.recordFailure(user.id, user.failedLoginAttempts + 1);
      throw new UnauthorizedException("Invalid credentials");
    }
    const deviceHash = this.tokens.hash(input.device.identifier);
    const device = await this.prisma.userDevice.upsert({
      where: { userId_deviceIdentifierHash: { userId: user.id, deviceIdentifierHash: deviceHash } },
      create: this.deviceData(user.id, input.device),
      update: {
        lastSeenAt: new Date(),
        applicationVersion: input.device.applicationVersion ?? null,
      },
    });
    const session = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        deviceId: device.id,
        refreshTokenHash: "0".repeat(64),
        expiresAt: this.refreshExpiry(),
        countryCode: user.countryCode,
      },
    });
    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
    return {
      userId: user.id,
      ...(await this.issue(user.id, session.id, user.countryCode ?? undefined)),
    };
  }

  async refresh(token: string): Promise<AuthTokens> {
    const parsed = this.tokens.parseRefreshToken(token);
    if (!parsed) throw new UnauthorizedException("Invalid session");
    const session = await this.prisma.userSession.findUnique({ where: { id: parsed.sessionId } });
    if (session?.status !== "ACTIVE" || session.expiresAt <= new Date()) {
      throw new UnauthorizedException("Invalid session");
    }
    if (session.refreshTokenHash !== parsed.hash) {
      await this.revokeForConsumedToken(session.id, parsed.hash);
      throw new UnauthorizedException("Invalid session");
    }
    const refresh = this.tokens.createRefreshToken(session.id);
    const accessToken = await this.tokens.createAccessToken(
      session.userId,
      session.id,
      session.countryCode ?? undefined,
    );
    const now = new Date();
    const rotated = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.userSession.updateMany({
        where: {
          id: session.id,
          status: "ACTIVE",
          expiresAt: { gt: now },
          refreshTokenHash: parsed.hash,
        },
        data: { refreshTokenHash: refresh.hash, lastActivityAt: now },
      });
      if (updated.count !== 1) return false;
      await tx.consumedSessionRefreshToken.create({
        data: { sessionId: session.id, tokenHash: parsed.hash },
      });
      return true;
    });
    if (!rotated) {
      await this.revokeForConsumedToken(session.id, parsed.hash);
      throw new UnauthorizedException("Invalid session");
    }
    return { accessToken, refreshToken: refresh.token, expiresIn: 900 };
  }

  private async revokeForConsumedToken(sessionId: string, tokenHash: string) {
    const consumed = await this.prisma.consumedSessionRefreshToken.findUnique({
      where: { sessionId_tokenHash: { sessionId, tokenHash } },
      select: { sessionId: true },
    });
    if (consumed !== null) {
      await this.prisma.userSession.updateMany({
        where: { id: sessionId, status: "ACTIVE" },
        data: { status: "REVOKED", revokedAt: new Date() },
      });
    }
  }

  async logout(token: string): Promise<void> {
    const parsed = this.tokens.parseRefreshToken(token);
    if (!parsed) return;
    await this.prisma.userSession.updateMany({
      where: { id: parsed.sessionId, status: "ACTIVE", refreshTokenHash: parsed.hash },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
  }

  async startPasswordRecovery(emailInput: string) {
    const email = normalizeEmailContact(emailInput);
    const neutral = { accepted: true as const, challengeId: randomUUID() };
    if (email === null) return neutral;
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, countryCode: true, status: true },
    });
    if (user === null || user.status === "CLOSED") return neutral;
    try {
      const issued = await this.challenges.issue({
        application: "CLIENT",
        channel: "EMAIL_OTP",
        clientRequestId: `recovery_${randomUUID().replaceAll("-", "")}`,
        contact: email,
        contactType: "EMAIL",
        maskedContact: maskVerificationContact(email, "EMAIL"),
        policyVersion: "2026-09",
        purpose: "PASSWORD_RECOVERY_EMAIL",
        userId: user.id,
        ...(user.countryCode === null ? {} : { countryCode: user.countryCode }),
      });
      return { ...neutral, challengeId: issued.challengeId };
    } catch {
      this.logger.warn("Password recovery challenge could not be issued");
      return neutral;
    }
  }

  async verifyPasswordRecovery(challengeId: string, code: string, verificationRequestId: string) {
    const challenge = await this.prisma.verificationChallenge.findUnique({
      where: { id: challengeId },
      select: { purpose: true, userId: true, challengeHash: true, expiresAt: true },
    });
    if (challenge?.purpose !== "PASSWORD_RECOVERY_EMAIL" || challenge.expiresAt <= new Date()) {
      throw new UnauthorizedException("Invalid password recovery");
    }
    try {
      await this.challenges.verify({
        challengeId,
        code,
        userId: challenge.userId,
        verificationRequestId,
      });
    } catch {
      throw new UnauthorizedException("Invalid password recovery");
    }
    // A generic challenge replay is not proof of possession for password recovery.
    const expected = Buffer.from(challenge.challengeHash, "utf8");
    const presented = Buffer.from(this.tokens.hash(code), "utf8");
    if (
      expected.length !== presented.length ||
      !timingSafeEqual(expected, presented) ||
      challenge.expiresAt <= new Date()
    )
      throw new UnauthorizedException("Invalid password recovery");
    return {
      recoveryToken: await this.tokens.createPasswordRecoveryToken(challenge.userId, challengeId),
    };
  }

  async completePasswordRecovery(recoveryToken: string, password: string): Promise<void> {
    let recovered: { userId: string; challengeId: string };
    try {
      recovered = await this.tokens.verifyPasswordRecoveryToken(recoveryToken);
    } catch {
      throw new UnauthorizedException("Invalid password recovery");
    }
    const challenge = await this.prisma.verificationChallenge.findFirst({
      where: {
        id: recovered.challengeId,
        userId: recovered.userId,
        purpose: "PASSWORD_RECOVERY_EMAIL",
        status: "VERIFIED",
      },
      select: { id: true },
    });
    if (challenge === null) throw new UnauthorizedException("Invalid password recovery");
    const passwordHash = await hash(password, {
      type: argon2id,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });
    await this.prisma.$transaction(async (tx) => {
      // Claiming the verified challenge in the same transaction makes the short-lived
      // recovery token single-use even when two requests arrive concurrently.
      const claimed = await tx.verificationChallenge.updateMany({
        where: { id: challenge.id, status: "VERIFIED" },
        data: { status: "SUPERSEDED" },
      });
      if (claimed.count !== 1) throw new UnauthorizedException("Invalid password recovery");
      await tx.authenticationMethod.update({
        where: { userId_type: { userId: recovered.userId, type: "PASSWORD" } },
        data: { secretHash: passwordHash },
      });
      await tx.userSession.updateMany({
        where: { userId: recovered.userId, status: "ACTIVE" },
        data: { status: "REVOKED", revokedAt: new Date() },
      });
      if (this.notifications !== undefined) {
        const wallet = await tx.wallet.findFirst({
          where: { ownerUserId: recovered.userId, type: "MAIN" },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { countryCode: true, environment: true },
        });
        if (wallet !== null) {
          await this.notifications.createWithClient(
            tx,
            {
              recipientUserId: recovered.userId,
              type: "identity.password.recovered",
              category: "SECURITY",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Mot de passe Mansa modifié",
              body: "Vos sessions ont été révoquées. Si vous n’avez pas effectué cette modification, contactez l’assistance Mansa.",
              locale: "fr-FR",
              countryCode: wallet.countryCode,
              environment: wallet.environment,
              idempotencyKey: `password-recovered:${challenge.id}`,
              source: "identity-password-recovery",
            },
            recovered.userId,
          );
        }
      }
    });
  }

  private async issue(
    userId: string,
    sessionId: string,
    countryCode?: string,
  ): Promise<AuthTokens> {
    const refresh = this.tokens.createRefreshToken(sessionId);
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { refreshTokenHash: refresh.hash, lastActivityAt: new Date() },
    });
    return {
      accessToken: await this.tokens.createAccessToken(userId, sessionId, countryCode),
      refreshToken: refresh.token,
      expiresIn: 900,
    };
  }

  private deviceData(userId: string, device: DeviceDto) {
    return {
      userId,
      deviceIdentifierHash: this.tokens.hash(device.identifier),
      name: device.name ?? null,
      operatingSystem: device.operatingSystem ?? null,
      applicationVersion: device.applicationVersion ?? null,
    };
  }

  private assertRequiredLegalConsents(consents: LegalConsentDto[]): void {
    const purposes = new Set(consents.map((consent) => consent.purpose));
    if (!purposes.has("TERMS_OF_SERVICE") || !purposes.has("PRIVACY_POLICY")) {
      throw new ConflictException("Required legal consents are missing");
    }
    if (purposes.size !== consents.length) throw new ConflictException("Duplicate legal consent");
  }

  private assertProfileInput(input: RegisterDto): void {
    const values = [input.firstName, input.lastName, input.username];
    if (
      values.some((value) => value !== undefined) &&
      values.some((value) => value === undefined)
    ) {
      throw new ConflictException("Profile details must be provided together");
    }
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  }

  private async recordFailure(userId: string, attempts: number): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: attempts,
        lockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null,
      },
    });
  }
}
