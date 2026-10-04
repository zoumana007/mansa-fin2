import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";

import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { AuthenticationContext } from "../security/authenticated-request.js";

const x25519PublicKeyLength = 32;

export function directPaymentConversationKey(firstUserId: string, secondUserId: string) {
  return [firstUserId, secondUserId].sort().join(":");
}

export interface RegisterConversationDeviceKeyInput {
  keyId: string;
  publicKey: string;
}

/**
 * This service registers public device material only. The private key, message
 * body and plaintext are deliberately outside of the API boundary.
 */
@Injectable()
export class PaymentConversationService {
  constructor(private readonly prisma: PrismaService) {}

  async listOwnDeviceKeys(authentication: AuthenticationContext) {
    const device = await this.currentDevice(authentication);
    return this.prisma.paymentConversationDeviceKey.findMany({
      where: { userId: authentication.userId, deviceId: device.id, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        keyId: true,
        algorithm: true,
        fingerprint: true,
        createdAt: true,
      },
    });
  }

  async registerOwnDeviceKey(
    authentication: AuthenticationContext,
    input: RegisterConversationDeviceKeyInput,
  ) {
    const publicKey = this.parseX25519PublicKey(input.publicKey);
    const fingerprint = createHash("sha256").update(publicKey).digest("hex");
    const device = await this.currentDevice(authentication);

    return this.prisma.$transaction(async (database) => {
      const existing = await database.paymentConversationDeviceKey.findUnique({
        where: { keyId: input.keyId },
        select: {
          id: true,
          userId: true,
          deviceId: true,
          publicKey: true,
          revokedAt: true,
          keyId: true,
          algorithm: true,
          fingerprint: true,
          createdAt: true,
        },
      });
      if (existing !== null) {
        if (existing.userId !== authentication.userId || existing.deviceId !== device.id)
          throw new ConflictException("Conversation device key is already registered");
        if (existing.publicKey !== input.publicKey)
          throw new ConflictException("Conversation device key cannot be replaced");
        if (existing.revokedAt !== null)
          throw new ConflictException("Conversation device key has been revoked");
        return this.publicKeyResponse(existing);
      }

      const now = new Date();
      await database.paymentConversationDeviceKey.updateMany({
        where: { userId: authentication.userId, deviceId: device.id, revokedAt: null },
        data: { revokedAt: now },
      });
      const key = await database.paymentConversationDeviceKey.create({
        data: {
          userId: authentication.userId,
          deviceId: device.id,
          keyId: input.keyId,
          algorithm: "X25519",
          publicKey: input.publicKey,
          fingerprint,
        },
        select: {
          keyId: true,
          algorithm: true,
          fingerprint: true,
          createdAt: true,
        },
      });
      return key;
    });
  }

  /**
   * A successful Mansa-to-Mansa transfer gets one durable direct thread. This
   * is conversation metadata only; the transfer remains the financial record.
   */
  ensureDirectWithClient(
    database: PrismaService | Prisma.TransactionClient,
    input: {
      firstUserId: string;
      secondUserId: string;
      countryCode: string;
      environment: string;
    },
  ) {
    const directKey = directPaymentConversationKey(input.firstUserId, input.secondUserId);
    return database.paymentConversation.upsert({
      where: { directKey },
      create: {
        publicReference: `pcv_${randomUUID().replaceAll("-", "")}`,
        kind: "DIRECT",
        directKey,
        countryCode: input.countryCode,
        environment: input.environment,
        participants: {
          create: [
            { userId: input.firstUserId, role: "MEMBER" },
            { userId: input.secondUserId, role: "MEMBER" },
          ],
        },
      },
      update: {},
      select: { id: true, publicReference: true },
    });
  }

  /**
   * Expense-group membership owns the corresponding group thread. Payment
   * shares stay independent financial requests and are not message bodies.
   */
  ensureExpenseGroupWithClient(
    database: PrismaService | Prisma.TransactionClient,
    input: {
      expenseGroupId: string;
      ownerUserId: string;
      memberUserIds: string[];
      countryCode: string;
      environment: string;
    },
  ) {
    return database.paymentConversation.upsert({
      where: { expenseGroupId: input.expenseGroupId },
      create: {
        publicReference: `pcv_${randomUUID().replaceAll("-", "")}`,
        kind: "GROUP",
        expenseGroupId: input.expenseGroupId,
        countryCode: input.countryCode,
        environment: input.environment,
        participants: {
          create: [
            { userId: input.ownerUserId, role: "OWNER" },
            ...input.memberUserIds.map((userId) => ({ userId, role: "MEMBER" as const })),
          ],
        },
      },
      update: {},
      select: { id: true, publicReference: true },
    });
  }

  private async currentDevice(authentication: AuthenticationContext) {
    const session = await this.prisma.userSession.findFirst({
      where: {
        id: authentication.sessionId,
        userId: authentication.userId,
        status: "ACTIVE",
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { device: { select: { id: true } } },
    });
    if (session === null) throw new UnauthorizedException("Session is no longer active");
    return session.device;
  }

  private parseX25519PublicKey(value: string): Buffer {
    const decoded = Buffer.from(value, "base64url");
    if (
      decoded.length !== x25519PublicKeyLength ||
      decoded.toString("base64url") !== value
    )
      throw new BadRequestException("Conversation public key is invalid");
    return decoded;
  }

  private publicKeyResponse(key: {
    keyId: string;
    algorithm: string;
    fingerprint: string;
    createdAt: Date;
  }) {
    return {
      keyId: key.keyId,
      algorithm: key.algorithm,
      fingerprint: key.fingerprint,
      createdAt: key.createdAt,
    };
  }
}
