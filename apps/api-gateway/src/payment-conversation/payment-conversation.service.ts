import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";

import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { AuthenticationContext } from "../security/authenticated-request.js";
import {
  acceptedRequestPaymentSelect,
  paymentRequestReceipt,
} from "../transfer/payment-request-confirmation.js";

const x25519PublicKeyLength = 32;
const conversationEnvelopePageSize = 50;

export function directPaymentConversationKey(firstUserId: string, secondUserId: string) {
  return [firstUserId, secondUserId].sort().join(":");
}

export interface RegisterConversationDeviceKeyInput {
  keyId: string;
  publicKey: string;
}

export interface SubmitConversationEnvelopeInput {
  recipientKeyId: string;
  algorithm: string;
  nonce: string;
  ciphertext: string;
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

  private ownConversationSelection(userId: string) {
    return {
      publicReference: true,
      kind: true,
      createdAt: true,
      updatedAt: true,
      expenseGroup: { select: { publicReference: true, name: true } },
      participants: {
        where: { userId: { not: userId } },
        select: {
          role: true,
          user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
        },
      },
    } as const;
  }

  async listOwnConversations(authentication: AuthenticationContext) {
    return this.prisma.paymentConversation.findMany({
      where: { participants: { some: { userId: authentication.userId } } },
      orderBy: { updatedAt: "desc" },
      select: this.ownConversationSelection(authentication.userId),
    });
  }

  async findOwnConversation(authentication: AuthenticationContext, publicReference: string) {
    if (!/^pcv_[a-f0-9]{32}$/.test(publicReference))
      throw new UnauthorizedException("Conversation is unavailable");
    const conversation = await this.prisma.paymentConversation.findFirst({
      where: { publicReference, participants: { some: { userId: authentication.userId } } },
      select: this.ownConversationSelection(authentication.userId),
    });
    if (conversation === null) throw new UnauthorizedException("Conversation is unavailable");
    return conversation;
  }

  async listConversationExpenseShares(
    authentication: AuthenticationContext,
    publicReference: string,
    expenseReference?: unknown,
  ) {
    if (
      expenseReference !== undefined &&
      (typeof expenseReference !== "string" || !/^exp_[a-f0-9]{32}$/.test(expenseReference))
    )
      return [];
    const userId = authentication.userId;
    const conversation = await this.prisma.paymentConversation.findFirst({
      where: { publicReference, participants: { some: { userId } } },
      select: {
        kind: true,
        expenseGroupId: true,
        countryCode: true,
        environment: true,
        participants: { select: { userId: true } },
      },
    });
    if (conversation === null) throw new UnauthorizedException("Conversation is unavailable");
    const peer = conversation.participants.find((item) => item.userId !== userId);
    const soleRecipient = (recipient: string) => ({
      some: { userId: recipient },
      none: { OR: [{ userId: null }, { userId: { not: recipient } }] },
    });
    const context =
      conversation.kind === "GROUP" && conversation.expenseGroupId !== null
        ? { expenseGroupId: conversation.expenseGroupId }
        : conversation.kind === "DIRECT" &&
            conversation.participants.length === 2 &&
            peer !== undefined
          ? {
              expenseGroupId: null,
              OR: [
                {
                  creatorUserId: userId,
                  participants: soleRecipient(peer.userId),
                },
                {
                  creatorUserId: peer.userId,
                  participants: soleRecipient(userId),
                },
              ],
            }
          : null;
    if (context === null) return [];
    const shares = await this.prisma.expenseShare.findMany({
      where: {
        ...context,
        countryCode: conversation.countryCode,
        environment: conversation.environment,
        ...(expenseReference === undefined ? {} : { publicReference: expenseReference }),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: expenseReference === undefined ? 50 : 1,
      select: {
        id: true,
        publicReference: true,
        totalAmount: true,
        creatorUserId: true,
        currencyCode: true,
        status: true,
        createdAt: true,
        participants: {
          where: { userId },
          select: { amount: true, status: true, paymentRequestPublicReference: true },
        },
      },
    });
    const progress = new Map<
      string,
      {
        total: number;
        paid: number;
        pending: number;
        awaitingPayment: number;
        unsent: number;
        guests: number;
        expired: number;
      }
    >();
    if (conversation.kind === "GROUP" && shares.length > 0) {
      const scope = { expenseShareId: { in: shares.map((share) => share.id) } };
      const [counts, unsent, guests] = await this.prisma.$transaction(
        [
          this.prisma.expenseShareParticipant.groupBy({
            by: ["expenseShareId", "status"],
            where: scope,
            _count: { _all: true },
          }),
          this.prisma.expenseShareParticipant.groupBy({
            by: ["expenseShareId"],
            where: {
              ...scope,
              status: "PENDING",
              userId: { not: null },
              paymentRequestPublicReference: null,
            },
            _count: { _all: true },
          }),
          this.prisma.expenseShareParticipant.groupBy({
            by: ["expenseShareId"],
            where: { ...scope, status: "PENDING", userId: null },
            _count: { _all: true },
          }),
        ],
        { isolationLevel: "RepeatableRead" },
      );
      for (const count of counts) {
        const summary = progress.get(count.expenseShareId) ?? {
          total: 0,
          paid: 0,
          pending: 0,
          awaitingPayment: 0,
          unsent: 0,
          guests: 0,
          expired: 0,
        };
        summary.total += count._count._all;
        if (count.status === "PAID") summary.paid += count._count._all;
        if (count.status === "PENDING") summary.pending += count._count._all;
        if (count.status === "EXPIRED") summary.expired += count._count._all;
        progress.set(count.expenseShareId, summary);
      }
      for (const [field, entries] of [
        ["unsent", unsent],
        ["guests", guests],
      ] as const) {
        for (const entry of entries) {
          const summary = progress.get(entry.expenseShareId);
          if (summary !== undefined) summary[field] = entry._count._all;
        }
      }
      for (const summary of progress.values())
        summary.awaitingPayment = summary.pending - summary.unsent - summary.guests;
    }
    const paidReferences = shares.flatMap(({ participants: [part] }) =>
      part?.status === "PAID" && part.paymentRequestPublicReference !== null
        ? [part.paymentRequestPublicReference]
        : [],
    );
    const paidRequests =
      paidReferences.length === 0
        ? []
        : await this.prisma.clientPaymentRequest.findMany({
            where: {
              publicReference: { in: paidReferences },
              status: "ACCEPTED",
              recipientUserId: userId,
              acceptedPayment: { is: { initiatedByUserId: userId, status: "COMPLETED" } },
            },
            select: {
              publicReference: true,
              requesterUserId: true,
              reference: true,
              acceptedPayment: { select: acceptedRequestPaymentSelect },
            },
          });
    const paidByReference = new Map(paidRequests.map((item) => [item.publicReference, item]));
    return shares.map(({ id, participants: [part], creatorUserId, ...share }) => {
      const request =
        part?.status === "PAID" && part.paymentRequestPublicReference !== null
          ? paidByReference.get(part.paymentRequestPublicReference)
          : undefined;
      const receipt =
        request?.reference === share.publicReference &&
        request.requesterUserId === creatorUserId &&
        request.acceptedPayment?.ledgerTransactionId != null
          ? paymentRequestReceipt(request.acceptedPayment.transfer)
          : null;
      return {
        ...share,
        canManage: creatorUserId === userId,
        totalAmount: share.totalAmount.toString(),
        progress: progress.get(id) ?? null,
        myPart:
          part === undefined
            ? null
            : {
                amount: part.amount.toString(),
                status: part.status,
                ...(share.status === "OPEN" &&
                part.status === "PENDING" &&
                part.paymentRequestPublicReference !== null
                  ? { requestReference: part.paymentRequestPublicReference }
                  : {}),
                ...(receipt?.amount === part.amount.toString() &&
                receipt.currencyCode === share.currencyCode
                  ? {
                      receipt: {
                        id: receipt.id,
                        reference: receipt.reference,
                        operationReference: receipt.operationReference,
                      },
                    }
                  : {}),
              },
      };
    });
  }

  async listConversationTransfers(authentication: AuthenticationContext, publicReference: string) {
    const userId = authentication.userId;
    const conversation = await this.prisma.paymentConversation.findFirst({
      where: { publicReference, participants: { some: { userId } } },
      select: { kind: true, environment: true, participants: { select: { userId: true } } },
    });
    if (conversation === null) throw new UnauthorizedException("Conversation is unavailable");
    const peer = conversation.participants.find((item) => item.userId !== userId);
    if (
      conversation.kind !== "DIRECT" ||
      conversation.participants.length !== 2 ||
      peer === undefined
    )
      return [];
    const [transfers, payments] = await Promise.all([
      this.prisma.transfer.findMany({
        where: {
          environment: conversation.environment,
          OR: [
            { initiatedByUserId: userId, recipientUserId: peer.userId },
            {
              initiatedByUserId: peer.userId,
              recipientUserId: userId,
              status: { in: ["COMPLETED", "REVERSED"] },
            },
          ],
        },
        select: {
          publicReference: true,
          type: true,
          status: true,
          amount: true,
          currencyCode: true,
          createdAt: true,
          initiatedByUserId: true,
          receipt: {
            select: {
              id: true,
              publicReference: true,
              status: true,
              senderUserId: true,
              recipientUserId: true,
            },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 50,
      }),
      this.prisma.payment.findMany({
        where: {
          environment: conversation.environment,
          type: "INTERNAL",
          transfer: { is: null },
          paymentRequest: { is: null },
          OR: [
            {
              initiatedByUserId: userId,
              payerWallet: { ownerUserId: userId },
              payeeWallet: { ownerUserId: peer.userId },
            },
            {
              initiatedByUserId: peer.userId,
              payerWallet: { ownerUserId: peer.userId },
              payeeWallet: { ownerUserId: userId },
              status: { in: ["COMPLETED", "REVERSED"] },
            },
          ],
        },
        select: {
          publicReference: true,
          type: true,
          status: true,
          amount: true,
          currencyCode: true,
          createdAt: true,
          initiatedByUserId: true,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 50,
      }),
    ]);
    return [...transfers, ...payments.map((payment) => ({ ...payment, receipt: null }))]
      .sort(
        (left, right) =>
          right.createdAt.getTime() - left.createdAt.getTime() ||
          right.publicReference.localeCompare(left.publicReference),
      )
      .slice(0, 50)
      .map(({ initiatedByUserId, receipt, ...row }) => ({
        ...row,
        amount: row.amount.toString(),
        direction: initiatedByUserId === userId ? ("SENT" as const) : ("RECEIVED" as const),
        receipt:
          receipt?.status === "ISSUED" &&
          (receipt.senderUserId === userId || receipt.recipientUserId === userId)
            ? { id: receipt.id, reference: receipt.publicReference }
            : null,
      }));
  }

  async listOwnDeviceEnvelopes(
    authentication: AuthenticationContext,
    conversationReference: string,
    before?: string,
  ) {
    const device = await this.currentDevice(authentication);
    const conversation = await this.memberConversation(
      authentication.userId,
      conversationReference,
    );
    const envelopes = await this.prisma.paymentConversationMessageEnvelope.findMany({
      where: {
        message: { conversationId: conversation.id, deletedAt: null },
        recipientDeviceKey: { userId: authentication.userId, deviceId: device.id, revokedAt: null },
      },
      ...(before === undefined ? {} : { cursor: { id: before }, skip: 1 }),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: conversationEnvelopePageSize + 1,
      select: {
        id: true,
        algorithm: true,
        nonce: true,
        ciphertext: true,
        createdAt: true,
        message: {
          select: {
            publicReference: true,
            senderUserId: true,
            createdAt: true,
            senderDeviceKey: { select: { keyId: true, publicKey: true } },
          },
        },
      },
    });
    const hasMore = envelopes.length > conversationEnvelopePageSize;
    const page = envelopes.slice(0, conversationEnvelopePageSize);
    return {
      items: page.reverse().map((envelope) => ({
        algorithm: envelope.algorithm,
        nonce: envelope.nonce,
        ciphertext: envelope.ciphertext,
        createdAt: envelope.createdAt,
        message: envelope.message,
      })),
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async listConversationDeviceKeys(
    authentication: AuthenticationContext,
    conversationReference: string,
  ) {
    const conversation = await this.memberConversation(
      authentication.userId,
      conversationReference,
    );
    const keys = await this.prisma.paymentConversationDeviceKey.findMany({
      where: {
        revokedAt: null,
        device: { sessions: { some: this.activeSessionWhere() } },
        user: { paymentConversationMemberships: { some: { conversationId: conversation.id } } },
      },
      select: { keyId: true, userId: true, algorithm: true, publicKey: true, fingerprint: true },
    });
    return keys.map((key) => ({
      ...key,
      isCurrentUser: key.userId === authentication.userId,
    }));
  }

  async submitOpaqueMessage(
    authentication: AuthenticationContext,
    conversationReference: string,
    input: { clientMessageId: string; envelopes: SubmitConversationEnvelopeInput[] },
  ) {
    const [device, conversation] = await Promise.all([
      this.currentDevice(authentication),
      this.memberConversation(authentication.userId, conversationReference),
    ]);
    return this.prisma.$transaction(async (database) => {
      const senderKey = await database.paymentConversationDeviceKey.findFirst({
        where: { userId: authentication.userId, deviceId: device.id, revokedAt: null },
        select: { id: true },
      });
      if (senderKey === null)
        throw new ConflictException("A current conversation device key is required");

      const existing = await database.paymentConversationMessage.findUnique({
        where: {
          senderUserId_clientMessageId: {
            senderUserId: authentication.userId,
            clientMessageId: input.clientMessageId,
          },
        },
        select: { publicReference: true, createdAt: true },
      });
      if (existing !== null) return existing;

      const participants = await database.paymentConversationParticipant.findMany({
        where: { conversationId: conversation.id },
        select: { userId: true },
      });
      const activeKeys = await database.paymentConversationDeviceKey.findMany({
        where: {
          userId: { in: participants.map((participant) => participant.userId) },
          revokedAt: null,
          device: { sessions: { some: this.activeSessionWhere() } },
        },
        select: { id: true, keyId: true },
      });
      const suppliedKeyIds = new Set(input.envelopes.map((envelope) => envelope.recipientKeyId));
      if (
        suppliedKeyIds.size !== input.envelopes.length ||
        activeKeys.length === 0 ||
        activeKeys.length !== suppliedKeyIds.size ||
        activeKeys.some((key) => !suppliedKeyIds.has(key.keyId))
      )
        throw new ConflictException(
          "An encrypted envelope is required for every active participant device",
        );

      const keyByExternalId = new Map(activeKeys.map((key) => [key.keyId, key.id]));
      const envelopes = input.envelopes.map((envelope) => {
        const recipientDeviceKeyId = keyByExternalId.get(envelope.recipientKeyId);
        if (recipientDeviceKeyId === undefined)
          throw new ConflictException("Conversation recipient key is unavailable");
        return { ...envelope, recipientDeviceKeyId };
      });
      return database.paymentConversationMessage.create({
        data: {
          publicReference: `pcm_${randomUUID().replaceAll("-", "")}`,
          conversationId: conversation.id,
          senderUserId: authentication.userId,
          senderDeviceKeyId: senderKey.id,
          clientMessageId: input.clientMessageId,
          envelopes: {
            create: envelopes.map((envelope) => ({
              recipientDeviceKeyId: envelope.recipientDeviceKeyId,
              algorithm: envelope.algorithm,
              nonce: envelope.nonce,
              ciphertext: envelope.ciphertext,
            })),
          },
        },
        select: { publicReference: true, createdAt: true },
      });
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

  /** A revoked or expired device session must stop receiving new E2E envelopes. */
  private activeSessionWhere() {
    return {
      status: "ACTIVE" as const,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    };
  }

  private async memberConversation(userId: string, publicReference: string) {
    const conversation = await this.prisma.paymentConversation.findFirst({
      where: { publicReference, participants: { some: { userId } } },
      select: { id: true },
    });
    if (conversation === null) throw new UnauthorizedException("Conversation is unavailable");
    return conversation;
  }

  private parseX25519PublicKey(value: string): Buffer {
    const decoded = Buffer.from(value, "base64url");
    if (decoded.length !== x25519PublicKeyLength || decoded.toString("base64url") !== value)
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
