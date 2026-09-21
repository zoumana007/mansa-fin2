import { randomInt } from "node:crypto";

import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import type {
  ContactProofStrength,
  VerificationChallengeChannel,
  VerificationSubmissionSource,
} from "../generated/prisma/client.js";
import { TokenService } from "./token.service.js";
import { VerificationDeliveryService } from "./verification-delivery.service.js";

export interface VerifyContactChallengeInput {
  challengeId: string;
  code: string;
  source?: VerificationSubmissionSource;
  userId: string;
  verificationRequestId: string;
}

export interface PromoteContactProofInput {
  challengeId: string;
  proofStrength: ContactProofStrength;
  riskDecisionReference?: string;
  userId: string;
}

export interface IssueVerificationChallengeInput {
  application: string;
  clientRequestId: string;
  channel: VerificationChallengeChannel;
  contact: string;
  contactType: "PHONE" | "EMAIL";
  countryCode?: string;
  maskedContact: string;
  policyVersion: string;
  purpose: string;
  userId: string;
}

@Injectable()
export class VerificationChallengeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly delivery: VerificationDeliveryService = new VerificationDeliveryService(),
  ) {}

  async issue(input: IssueVerificationChallengeInput) {
    this.assertChannelMatchesContact(input.contactType, input.channel);
    this.assertPurposeMatchesContact(input.contactType, input.purpose);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const contactHash = this.tokens.hash(input.contact);
    const requestFingerprint = this.tokens.hash(
      [
        input.application,
        input.channel,
        contactHash,
        input.contactType,
        input.countryCode ?? "",
        input.policyVersion,
        input.purpose,
      ].join("\u0000"),
    );
    const issued = await this.prisma.$transaction(async (tx) => {
      const previous = await tx.verificationChallenge.findUnique({
        where: {
          userId_application_purpose_clientRequestId: {
            userId: input.userId,
            application: input.application,
            purpose: input.purpose,
            clientRequestId: input.clientRequestId,
          },
        },
        select: {
          expiresAt: true,
          id: true,
          maskedContact: true,
          requestFingerprint: true,
          status: true,
        },
      });
      if (previous !== null) {
        if (previous.requestFingerprint !== requestFingerprint)
          throw new ConflictException("Verification request id is already in use");
        return { challenge: previous, reused: true };
      }
      await tx.verificationChallenge.updateMany({
        where: {
          userId: input.userId,
          contactHash,
          contactType: input.contactType,
          purpose: input.purpose,
          application: input.application,
          status: { in: ["CREATED", "DISPATCHING", "SENT", "DELIVERED", "VERIFYING"] },
        },
        data: { status: "SUPERSEDED" },
      });
      const challenge = await tx.verificationChallenge.create({
        data: {
          userId: input.userId,
          contactType: input.contactType,
          contactHash,
          maskedContact: input.maskedContact,
          countryCode: input.countryCode ?? null,
          purpose: input.purpose,
          application: input.application,
          policyVersion: input.policyVersion,
          clientRequestId: input.clientRequestId,
          requestFingerprint,
          channel: input.channel,
          challengeHash: this.tokens.hash(code),
          resendAvailableAt: new Date(now.getTime() + 60 * 1000),
          expiresAt,
          deliveryAttempts: { create: { channel: input.channel } },
        },
        select: { id: true, expiresAt: true, maskedContact: true, status: true },
      });
      return { challenge, reused: false } as const;
    });
    const { challenge } = issued;
    if (issued.reused) {
      return {
        challengeId: challenge.id,
        expiresAt: challenge.expiresAt,
        maskedContact: challenge.maskedContact,
        status: challenge.status,
      };
    }
    try {
      await this.prisma.verificationChallenge.updateMany({
        where: { id: challenge.id, status: "CREATED" },
        data: { status: "DISPATCHING" },
      });
      const delivery = await this.delivery.deliver({
        challengeId: challenge.id,
        channel: input.channel,
        code,
        contact: input.contact,
        purpose: input.purpose,
      });
      await this.prisma.verificationDeliveryAttempt.updateMany({
        where: { verificationChallengeId: challenge.id, status: "REQUESTED" },
        data: {
          status: "SENT",
          completedAt: new Date(),
          providerReferenceHash:
            delivery.providerReference === undefined
              ? null
              : this.tokens.hash(delivery.providerReference),
        },
      });
      await this.prisma.verificationChallenge.updateMany({
        where: { id: challenge.id, status: "DISPATCHING" },
        data: { status: "SENT" },
      });
    } catch (error) {
      await this.prisma.$transaction([
        this.prisma.verificationDeliveryAttempt.updateMany({
          where: { verificationChallengeId: challenge.id, status: "REQUESTED" },
          data: { status: "FAILED", completedAt: new Date(), errorCode: "DELIVERY_UNAVAILABLE" },
        }),
        this.prisma.verificationChallenge.updateMany({
          where: { id: challenge.id, status: { in: ["CREATED", "DISPATCHING"] } },
          data: { status: "DELIVERY_FAILED" },
        }),
      ]);
      throw error;
    }
    return {
      challengeId: challenge.id,
      expiresAt: challenge.expiresAt,
      maskedContact: challenge.maskedContact,
      status: "SENT" as const,
    };
  }

  async verify(
    input: VerifyContactChallengeInput,
  ): Promise<{ challengeId: string; verified: true }> {
    const now = new Date();
    const previous = await this.prisma.verificationAttempt.findUnique({
      where: {
        verificationChallengeId_verificationRequestId: {
          verificationChallengeId: input.challengeId,
          verificationRequestId: input.verificationRequestId,
        },
      },
      include: { challenge: { select: { userId: true } } },
    });
    if (previous !== null) {
      if (previous.challenge.userId !== input.userId)
        throw new BadRequestException("Invalid verification challenge");
      if (previous.result === "VERIFIED" || previous.result === "ALREADY_VERIFIED") {
        return { challengeId: input.challengeId, verified: true };
      }
      throw new BadRequestException("Verification request already processed");
    }
    const attempt = await this.prisma.verificationAttempt.create({
      data: {
        verificationChallengeId: input.challengeId,
        verificationRequestId: input.verificationRequestId,
        result: "SUBMITTED",
        source: input.source ?? "UNKNOWN",
      },
      select: { id: true },
    });
    const challenge = await this.prisma.verificationChallenge.findFirst({
      where: { id: input.challengeId, userId: input.userId },
      select: {
        attempts: true,
        challengeHash: true,
        expiresAt: true,
        id: true,
        maxAttempts: true,
        status: true,
      },
    });
    if (challenge?.status === "VERIFIED") {
      await this.recordAttemptResult(attempt.id, "ALREADY_VERIFIED");
      return { challengeId: challenge.id, verified: true };
    }
    if (challenge?.status !== "SENT" && challenge?.status !== "DELIVERED") {
      await this.recordAttemptResult(attempt.id, "LOCKED");
      throw new BadRequestException("Invalid verification challenge");
    }
    if (challenge.expiresAt <= now) {
      await this.prisma.verificationChallenge.updateMany({
        where: { id: challenge.id, status: { in: ["SENT", "DELIVERED"] }, expiresAt: { lte: now } },
        data: { status: "EXPIRED" },
      });
      await this.recordAttemptResult(attempt.id, "EXPIRED");
      throw new BadRequestException("Verification challenge expired");
    }

    if (this.tokens.hash(input.code) !== challenge.challengeHash) {
      const attempts = challenge.attempts + 1;
      const recorded = await this.prisma.verificationChallenge.updateMany({
        where: {
          id: challenge.id,
          status: { in: ["SENT", "DELIVERED"] },
          attempts: challenge.attempts,
        },
        data: {
          attempts,
          ...(attempts >= challenge.maxAttempts ? { status: "LOCKED" } : {}),
        },
      });
      if (recorded.count !== 1) throw new ConflictException("Verification challenge changed");
      await this.recordAttemptResult(
        attempt.id,
        attempts >= challenge.maxAttempts ? "LOCKED" : "INVALID",
      );
      throw new BadRequestException("Invalid verification code");
    }

    const verified = await this.prisma.verificationChallenge.updateMany({
      where: {
        id: challenge.id,
        status: { in: ["SENT", "DELIVERED"] },
        attempts: challenge.attempts,
        expiresAt: { gt: now },
      },
      data: { status: "VERIFIED", verifiedAt: now },
    });
    if (verified.count !== 1) throw new ConflictException("Verification challenge changed");
    await this.recordAttemptResult(attempt.id, "VERIFIED");
    return { challengeId: challenge.id, verified: true };
  }

  async getStatus(challengeId: string, userId: string) {
    const challenge = await this.prisma.verificationChallenge.findFirst({
      where: { id: challengeId, userId },
      select: {
        attempts: true,
        channel: true,
        expiresAt: true,
        maskedContact: true,
        maxAttempts: true,
        resendAvailableAt: true,
        status: true,
      },
    });
    if (challenge === null) throw new BadRequestException("Invalid verification challenge");
    const hasExpired =
      challenge.expiresAt <= new Date() &&
      (challenge.status === "SENT" || challenge.status === "DELIVERED");
    if (hasExpired) {
      await this.prisma.verificationChallenge.updateMany({
        where: {
          id: challengeId,
          status: { in: ["SENT", "DELIVERED"] },
          expiresAt: { lte: new Date() },
        },
        data: { status: "EXPIRED" },
      });
    }
    const status = hasExpired ? "EXPIRED" : challenge.status;
    return {
      channel: challenge.channel,
      expiresAt: challenge.expiresAt,
      maskedContact: challenge.maskedContact,
      nextAction: this.nextActionForStatus(status),
      remainingAttempts: Math.max(0, challenge.maxAttempts - challenge.attempts),
      resendAvailableAt: challenge.resendAvailableAt,
      status,
    };
  }

  async promoteContactProof(input: PromoteContactProofInput) {
    return this.prisma.$transaction(async (tx) => {
      const challenge = await tx.verificationChallenge.findFirst({
        where: { id: input.challengeId, userId: input.userId, status: "VERIFIED" },
        include: { contactProof: true },
      });
      if (challenge === null)
        throw new BadRequestException("Verification challenge is not verified");
      if (challenge.contactProof !== null) return challenge.contactProof;

      const activeProof = await tx.contactProof.findFirst({
        where: {
          contactHash: challenge.contactHash,
          contactType: challenge.contactType,
          status: "ACTIVE",
        },
      });
      if (activeProof !== null && activeProof.userId !== input.userId) {
        throw new ConflictException("Contact is already associated with another identity");
      }
      if (activeProof !== null) {
        await tx.contactProof.update({
          where: { id: activeProof.id },
          data: { status: "SUPERSEDED" },
        });
        await tx.contactProofAudit.create({
          data: {
            contactProofId: activeProof.id,
            actorUserId: input.userId,
            action: "contact.proof.superseded",
            details: { replacementChallengeId: challenge.id },
          },
        });
      }

      const proof = await tx.contactProof.create({
        data: {
          userId: input.userId,
          contactType: challenge.contactType,
          contactHash: challenge.contactHash,
          maskedContact: challenge.maskedContact,
          countryCode: challenge.countryCode,
          verificationChallengeId: challenge.id,
          verificationPurpose: challenge.purpose,
          proofStrength: input.proofStrength,
          policyVersion: challenge.policyVersion,
          application: challenge.application,
          riskDecisionReference: input.riskDecisionReference ?? null,
        },
      });
      await tx.contactProofAudit.create({
        data: {
          contactProofId: proof.id,
          actorUserId: input.userId,
          action: "contact.proof.created",
          details: {
            application: challenge.application,
            contactType: challenge.contactType,
            purpose: challenge.purpose,
            verificationChallengeId: challenge.id,
          },
        },
      });
      return proof;
    });
  }

  private assertChannelMatchesContact(
    contactType: IssueVerificationChallengeInput["contactType"],
    channel: VerificationChallengeChannel,
  ): void {
    const isPhoneChannel = channel === "SMS" || channel === "WHATSAPP";
    const isEmailChannel = channel === "EMAIL_OTP" || channel === "EMAIL_MAGIC_LINK";
    if (
      (contactType === "PHONE" && !isPhoneChannel) ||
      (contactType === "EMAIL" && !isEmailChannel)
    ) {
      throw new BadRequestException("Verification channel does not match contact type");
    }
  }

  private recordAttemptResult(
    attemptId: string,
    result: "ALREADY_VERIFIED" | "EXPIRED" | "INVALID" | "LOCKED" | "VERIFIED",
  ): Promise<unknown> {
    return this.prisma.verificationAttempt.update({ where: { id: attemptId }, data: { result } });
  }

  private assertPurposeMatchesContact(
    contactType: IssueVerificationChallengeInput["contactType"],
    purpose: string,
  ): void {
    if (
      (purpose === "SIGNUP_PHONE_VERIFY" && contactType !== "PHONE") ||
      ((purpose === "SIGNUP_EMAIL_VERIFY" || purpose === "PASSWORD_RECOVERY_EMAIL") &&
        contactType !== "EMAIL")
    ) {
      throw new BadRequestException("Verification purpose does not match contact type");
    }
  }

  private nextActionForStatus(
    status: string,
  ): "CONTACT_SUPPORT" | "DONE" | "ENTER_CODE" | "RESTART" | "WAIT" {
    if (status === "SENT" || status === "DELIVERED") return "ENTER_CODE";
    if (status === "VERIFIED") return "DONE";
    if (status === "CREATED" || status === "DISPATCHING" || status === "VERIFYING") return "WAIT";
    if (status === "LOCKED" || status === "BLOCKED_BY_POLICY") return "CONTACT_SUPPORT";
    return "RESTART";
  }
}
