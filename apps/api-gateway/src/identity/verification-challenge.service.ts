import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import type { ContactProofStrength } from "../generated/prisma/client.js";
import { TokenService } from "./token.service.js";

export interface VerifyContactChallengeInput {
  challengeId: string;
  code: string;
  userId: string;
}

export interface PromoteContactProofInput {
  challengeId: string;
  proofStrength: ContactProofStrength;
  riskDecisionReference?: string;
  userId: string;
}

@Injectable()
export class VerificationChallengeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async verify(input: VerifyContactChallengeInput): Promise<{ challengeId: string; verified: true }> {
    const now = new Date();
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
    if (challenge?.status !== "PENDING") {
      throw new BadRequestException("Invalid verification challenge");
    }
    if (challenge.expiresAt <= now) {
      await this.prisma.verificationChallenge.updateMany({
        where: { id: challenge.id, status: "PENDING", expiresAt: { lte: now } },
        data: { status: "EXPIRED" },
      });
      throw new BadRequestException("Verification challenge expired");
    }

    if (this.tokens.hash(input.code) !== challenge.challengeHash) {
      const attempts = challenge.attempts + 1;
      const recorded = await this.prisma.verificationChallenge.updateMany({
        where: { id: challenge.id, status: "PENDING", attempts: challenge.attempts },
        data: {
          attempts,
          ...(attempts >= challenge.maxAttempts ? { status: "BLOCKED" } : {}),
        },
      });
      if (recorded.count !== 1) throw new ConflictException("Verification challenge changed");
      throw new BadRequestException("Invalid verification code");
    }

    const verified = await this.prisma.verificationChallenge.updateMany({
      where: {
        id: challenge.id,
        status: "PENDING",
        attempts: challenge.attempts,
        expiresAt: { gt: now },
      },
      data: { status: "VERIFIED", verifiedAt: now },
    });
    if (verified.count !== 1) throw new ConflictException("Verification challenge changed");
    return { challengeId: challenge.id, verified: true };
  }

  async promoteContactProof(input: PromoteContactProofInput) {
    return this.prisma.$transaction(async (tx) => {
      const challenge = await tx.verificationChallenge.findFirst({
        where: { id: input.challengeId, userId: input.userId, status: "VERIFIED" },
        include: { contactProof: true },
      });
      if (challenge === null) throw new BadRequestException("Verification challenge is not verified");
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
}
