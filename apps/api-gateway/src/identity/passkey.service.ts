import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";

import type { Environment } from "../config/environment.js";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticationContext } from "../security/authenticated-request.js";
import type {
  FinishPasskeyAuthenticationDto,
  FinishPasskeyRegistrationDto,
} from "./dto/passkey.dto.js";
import { TokenService } from "./token.service.js";

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class PasskeyService {
  private readonly origin: string;
  private readonly rpId: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    config: ConfigService<Environment, true>,
  ) {
    this.origin = config.get("WEBAUTHN_ORIGIN", { infer: true });
    this.rpId = config.get("WEBAUTHN_RP_ID", { infer: true });
  }

  list(userId: string) {
    return this.prisma.passkeyCredential.findMany({
      where: { userId, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        deviceType: true,
        backedUp: true,
        createdAt: true,
        lastUsedAt: true,
      },
    });
  }

  async revoke(passkeyId: string, reason: string, userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const passkey = await tx.passkeyCredential.findFirst({
        where: { id: passkeyId, userId, revokedAt: null },
        select: { id: true, deviceType: true, backedUp: true },
      });
      if (passkey === null) throw new NotFoundException("Passkey not found");
      const now = new Date();
      const revoked = await tx.passkeyCredential.updateMany({
        where: { id: passkeyId, userId, revokedAt: null },
        data: { revokedAt: now },
      });
      if (revoked.count !== 1) throw new ConflictException("Passkey state changed");
      await tx.userSession.updateMany({
        where: { userId, status: "ACTIVE", revokedAt: null },
        data: { authenticationAssurance: "PASSWORD", mfaVerifiedAt: null },
      });
      await tx.accessAudit.create({
        data: {
          actorUserId: userId,
          action: "identity.passkey.revoke",
          targetType: "passkey_credential",
          targetId: passkeyId,
          reason: reason.trim(),
          previousValue: { deviceType: passkey.deviceType, backedUp: passkey.backedUp },
        },
      });
    });
  }

  async createRegistrationOptions(authentication: AuthenticationContext) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: authentication.userId },
      select: {
        email: true,
        passkeyCredentials: {
          where: { revokedAt: null },
          select: { credentialId: true, transports: true },
        },
      },
    });
    const options = await generateRegistrationOptions({
      rpName: "MANSA",
      rpID: this.rpId,
      userName: user.email,
      userID: this.uuidBytes(authentication.userId),
      attestationType: "none",
      authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
      excludeCredentials: user.passkeyCredentials.map((credential) => ({
        id: credential.credentialId,
        transports: credential.transports as AuthenticatorTransportFuture[],
      })),
    });
    const challenge = await this.prisma.webAuthnChallenge.create({
      data: {
        userId: authentication.userId,
        sessionId: authentication.sessionId,
        purpose: "REGISTRATION",
        challengeHash: this.tokens.hash(options.challenge),
        expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
      },
      select: { id: true, expiresAt: true },
    });
    return { challengeId: challenge.id, expiresAt: challenge.expiresAt, options };
  }

  async verifyRegistration(
    authentication: AuthenticationContext,
    input: FinishPasskeyRegistrationDto,
  ) {
    const challenge = await this.prisma.webAuthnChallenge.findFirst({
      where: {
        id: input.challengeId,
        userId: authentication.userId,
        sessionId: authentication.sessionId,
        purpose: "REGISTRATION",
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (challenge === null) throw new BadRequestException("Invalid passkey registration");

    try {
      const verification = await verifyRegistrationResponse({
        response: input.response as RegistrationResponseJSON,
        expectedChallenge: (value) => this.tokens.hash(value) === challenge.challengeHash,
        expectedOrigin: this.origin,
        expectedRPID: this.rpId,
        requireUserVerification: true,
      });
      if (!verification.verified) throw new BadRequestException("Invalid passkey registration");
      const { credential, credentialDeviceType, credentialBackedUp } =
        verification.registrationInfo;
      const name = input.name?.trim();
      return await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.webAuthnChallenge.updateMany({
          where: { id: challenge.id, consumedAt: null, expiresAt: { gt: new Date() } },
          data: { consumedAt: new Date() },
        });
        if (claimed.count !== 1) throw new ConflictException("Passkey challenge was already used");
        const passkey = await tx.passkeyCredential.create({
          data: {
            userId: authentication.userId,
            credentialId: credential.id,
            publicKey: credential.publicKey,
            counter: BigInt(credential.counter),
            transports: credential.transports ?? [],
            deviceType: credentialDeviceType,
            backedUp: credentialBackedUp,
            name: name === "" ? null : (name ?? null),
          },
          select: { id: true, name: true, deviceType: true, backedUp: true, createdAt: true },
        });
        return passkey;
      });
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      throw new BadRequestException("Invalid passkey registration");
    }
  }

  async createAuthenticationOptions(authentication: AuthenticationContext) {
    const credentials = await this.prisma.passkeyCredential.findMany({
      where: { userId: authentication.userId, revokedAt: null },
      select: { credentialId: true, transports: true },
    });
    if (credentials.length === 0) throw new BadRequestException("No active passkey is available");
    const options = await generateAuthenticationOptions({
      rpID: this.rpId,
      userVerification: "required",
      allowCredentials: credentials.map((credential) => ({
        id: credential.credentialId,
        transports: credential.transports as AuthenticatorTransportFuture[],
      })),
    });
    const challenge = await this.prisma.webAuthnChallenge.create({
      data: {
        userId: authentication.userId,
        sessionId: authentication.sessionId,
        purpose: "AUTHENTICATION",
        challengeHash: this.tokens.hash(options.challenge),
        expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
      },
      select: { id: true, expiresAt: true },
    });
    return { challengeId: challenge.id, expiresAt: challenge.expiresAt, options };
  }

  async verifyAuthentication(
    authentication: AuthenticationContext,
    input: FinishPasskeyAuthenticationDto,
  ) {
    const response = input.response as AuthenticationResponseJSON;
    const [challenge, credential] = await Promise.all([
      this.prisma.webAuthnChallenge.findFirst({
        where: {
          id: input.challengeId,
          userId: authentication.userId,
          sessionId: authentication.sessionId,
          purpose: "AUTHENTICATION",
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
      }),
      this.prisma.passkeyCredential.findFirst({
        where: { userId: authentication.userId, credentialId: response.id, revokedAt: null },
      }),
    ]);
    if (challenge === null || credential === null)
      throw new BadRequestException("Invalid passkey authentication");
    if (credential.counter > BigInt(Number.MAX_SAFE_INTEGER))
      throw new BadRequestException("Invalid passkey authentication");
    try {
      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: (value) => this.tokens.hash(value) === challenge.challengeHash,
        expectedOrigin: this.origin,
        expectedRPID: this.rpId,
        requireUserVerification: true,
        credential: {
          id: credential.credentialId,
          publicKey: credential.publicKey,
          counter: Number(credential.counter),
          transports: credential.transports as AuthenticatorTransportFuture[],
        },
      });
      if (!verification.verified) throw new BadRequestException("Invalid passkey authentication");
      const now = new Date();
      await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.webAuthnChallenge.updateMany({
          where: { id: challenge.id, consumedAt: null, expiresAt: { gt: now } },
          data: { consumedAt: now },
        });
        if (claimed.count !== 1) throw new ConflictException("Passkey challenge was already used");
        const advanced = await tx.passkeyCredential.updateMany({
          where: { id: credential.id, counter: credential.counter, revokedAt: null },
          data: { counter: BigInt(verification.authenticationInfo.newCounter), lastUsedAt: now },
        });
        if (advanced.count !== 1) throw new ConflictException("Passkey state changed");
        const elevated = await tx.userSession.updateMany({
          where: {
            id: authentication.sessionId,
            userId: authentication.userId,
            status: "ACTIVE",
            revokedAt: null,
            expiresAt: { gt: now },
          },
          data: { authenticationAssurance: "PHISHING_RESISTANT", mfaVerifiedAt: now },
        });
        if (elevated.count !== 1) throw new ConflictException("Session is no longer active");
      });
      return { verified: true, authenticationAssurance: "PHISHING_RESISTANT" as const };
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      throw new BadRequestException("Invalid passkey authentication");
    }
  }

  private uuidBytes(id: string): Uint8Array<ArrayBuffer> {
    const hexadecimal = id.replaceAll("-", "");
    const bytes = new Uint8Array(16);
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Number.parseInt(hexadecimal.slice(index * 2, index * 2 + 2), 16);
    }
    return bytes;
  }
}
