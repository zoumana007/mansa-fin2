import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { TokenService } from "./token.service.js";

export interface VerifyContactChallengeInput {
  challengeId: string;
  code: string;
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
}
