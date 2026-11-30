import { createHash, randomUUID } from "node:crypto";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import type { CreatePrivacyRequestDto } from "./dto/privacy-request.dto.js";

const requestSelection = {
  id: true,
  publicReference: true,
  type: true,
  status: true,
  description: true,
  countryCode: true,
  environment: true,
  identityVerifiedAt: true,
  version: true,
  cancelledAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

function requestHash(input: CreatePrivacyRequestDto): string {
  return createHash("sha256")
    .update(JSON.stringify({ type: input.type, description: input.description.trim() }), "utf8")
    .digest("hex");
}

@Injectable()
export class PrivacyRequestService {
  constructor(private readonly prisma: PrismaService) {}

  async createSelf(userId: string, input: CreatePrivacyRequestDto) {
    const hash = requestHash(input);
    return this.prisma.$transaction(async (database) => {
      const existing = await database.privacyRequest.findUnique({
        where: {
          subjectUserId_idempotencyKey: {
            subjectUserId: userId,
            idempotencyKey: input.idempotencyKey,
          },
        },
        select: { id: true, requestHash: true },
      });
      if (existing !== null) {
        if (existing.requestHash !== hash)
          throw new ConflictException("Idempotency key already used");
        return database.privacyRequest.findUniqueOrThrow({
          where: { id: existing.id },
          select: requestSelection,
        });
      }
      const user = await database.user.findUnique({
        where: { id: userId },
        select: {
          countryCode: true,
          wallets: {
            where: { type: "MAIN" },
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { countryCode: true, environment: true },
          },
        },
      });
      const wallet = user?.wallets[0];
      if (user === null || wallet === undefined)
        throw new ConflictException("Privacy request context is unavailable");
      const now = new Date();
      const created = await database.privacyRequest.create({
        data: {
          publicReference: `prv_${randomUUID().replaceAll("-", "")}`,
          subjectUserId: userId,
          type: input.type,
          description: input.description.trim(),
          countryCode: user.countryCode ?? wallet.countryCode,
          environment: wallet.environment,
          idempotencyKey: input.idempotencyKey,
          requestHash: hash,
          identityVerifiedAt: now,
        },
        select: requestSelection,
      });
      await database.privacyRequestAudit.create({
        data: {
          requestId: created.id,
          actorUserId: userId,
          action: "privacy.request.created_mfa_verified",
          toStatus: "VERIFIED",
        },
      });
      return created;
    });
  }

  listSelf(userId: string) {
    return this.prisma.privacyRequest.findMany({
      where: { subjectUserId: userId },
      select: requestSelection,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async getSelf(userId: string, requestId: string) {
    const request = await this.prisma.privacyRequest.findFirst({
      where: { id: requestId, subjectUserId: userId },
      select: requestSelection,
    });
    if (request === null) throw new NotFoundException("Privacy request not found");
    return request;
  }

  async cancelSelf(userId: string, requestId: string, expectedVersion: number) {
    return this.prisma.$transaction(async (database) => {
      const request = await database.privacyRequest.findFirst({
        where: { id: requestId, subjectUserId: userId },
        select: { id: true, status: true, version: true },
      });
      if (request === null) throw new NotFoundException("Privacy request not found");
      if (request.status !== "VERIFIED")
        throw new ConflictException("Privacy request can no longer be cancelled");
      const cancelledAt = new Date();
      const changed = await database.privacyRequest.updateMany({
        where: {
          id: requestId,
          subjectUserId: userId,
          status: "VERIFIED",
          version: expectedVersion,
        },
        data: { status: "CANCELLED", cancelledAt, version: { increment: 1 } },
      });
      if (changed.count !== 1)
        throw new ConflictException("Privacy request was modified concurrently");
      await database.privacyRequestAudit.create({
        data: {
          requestId,
          actorUserId: userId,
          action: "privacy.request.cancelled_by_subject",
          fromStatus: "VERIFIED",
          toStatus: "CANCELLED",
        },
      });
      return database.privacyRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: requestSelection,
      });
    });
  }
}
