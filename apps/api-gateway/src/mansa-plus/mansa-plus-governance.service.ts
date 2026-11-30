import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "node:crypto";
import type { Prisma } from "../generated/prisma/client.js";

import { PrismaService } from "../database/prisma.service.js";
import { isMansaPlusRuntimeSectionCollection } from "./mansa-plus-runtime.js";

interface DraftInput {
  countryCode: string;
  locale: string;
  validFrom: Date;
  validUntil?: Date | null;
  sections: unknown;
}

@Injectable()
export class MansaPlusGovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.mansaPlusExperienceSnapshot.findMany({
      orderBy: [{ updatedAt: "desc" }],
      select: {
        countryCode: true,
        createdAt: true,
        id: true,
        locale: true,
        publishedAt: true,
        status: true,
        updatedAt: true,
        validFrom: true,
        validUntil: true,
        version: true,
      },
    });
  }

  async createDraft(input: DraftInput, actorUserId: string, reason: string) {
    this.validateInput(input);
    return this.prisma.$transaction(async (database) => {
      const latest = await database.mansaPlusExperienceSnapshot.findFirst({
        where: {
          appSurface: "CLIENT_MOBILE",
          countryCode: input.countryCode,
          locale: input.locale,
        },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      const snapshot = await database.mansaPlusExperienceSnapshot.create({
        data: {
          appSurface: "CLIENT_MOBILE",
          assetsManifestVersion: "1",
          contentHash: this.hash(input.sections),
          countryCode: input.countryCode,
          createdByUserId: actorUserId,
          eligibilityPolicyVersion: "1",
          locale: input.locale,
          sections: input.sections as Prisma.InputJsonValue,
          validFrom: input.validFrom,
          validUntil: input.validUntil ?? null,
          version: (latest?.version ?? 0) + 1,
        },
      });
      await this.audit(
        database,
        snapshot.id,
        actorUserId,
        "mansa_plus.snapshot.draft.created",
        reason,
        { version: snapshot.version },
      );
      return snapshot;
    });
  }

  async updateDraft(snapshotId: string, input: DraftInput, actorUserId: string, reason: string) {
    this.validateInput(input);
    return this.prisma.$transaction(async (database) => {
      const updated = await database.mansaPlusExperienceSnapshot.updateMany({
        where: { id: snapshotId, status: "DRAFT" },
        data: {
          contentHash: this.hash(input.sections),
          sections: input.sections as Prisma.InputJsonValue,
          validFrom: input.validFrom,
          validUntil: input.validUntil ?? null,
        },
      });
      if (updated.count !== 1)
        throw new ConflictException("Only a draft Mansa+ snapshot can be updated");
      await this.audit(
        database,
        snapshotId,
        actorUserId,
        "mansa_plus.snapshot.draft.updated",
        reason,
      );
      return this.requireSnapshot(database, snapshotId);
    });
  }

  submit(snapshotId: string, actorUserId: string, reason: string) {
    return this.transition(snapshotId, "DRAFT", "CONTENT_REVIEW", actorUserId, reason, "submitted");
  }

  async review(snapshotId: string, actorUserId: string, reason: string) {
    const snapshot = await this.requireSnapshot(this.prisma, snapshotId);
    if (snapshot.createdByUserId === actorUserId)
      throw new ConflictException("Snapshot maker cannot review it");
    return this.transition(
      snapshotId,
      "CONTENT_REVIEW",
      "RULE_VALIDATION",
      actorUserId,
      reason,
      "reviewed",
      { reviewedByUserId: actorUserId },
    );
  }

  async approve(snapshotId: string, actorUserId: string, reason: string) {
    const snapshot = await this.requireSnapshot(this.prisma, snapshotId);
    if (snapshot.createdByUserId === actorUserId || snapshot.reviewedByUserId === actorUserId)
      throw new ConflictException("Snapshot maker or reviewer cannot approve it");
    return this.transition(
      snapshotId,
      "RULE_VALIDATION",
      "PREVIEW",
      actorUserId,
      reason,
      "approved",
      { approvedByUserId: actorUserId },
    );
  }

  async publish(snapshotId: string, actorUserId: string, reason: string) {
    const snapshot = await this.requireSnapshot(this.prisma, snapshotId);
    if (snapshot.createdByUserId === actorUserId || snapshot.approvedByUserId === actorUserId)
      throw new ConflictException("Snapshot maker or approver cannot publish it");
    return this.prisma.$transaction(async (database) => {
      const result = await database.mansaPlusExperienceSnapshot.updateMany({
        where: { id: snapshotId, status: "PREVIEW" },
        data: { publishedAt: new Date(), publishedByUserId: actorUserId, status: "PUBLISHED" },
      });
      if (result.count !== 1)
        throw new ConflictException("Snapshot changed or is not ready to publish");
      await this.audit(database, snapshotId, actorUserId, "mansa_plus.snapshot.published", reason);
      return this.requireSnapshot(database, snapshotId);
    });
  }

  private validateInput(input: DraftInput) {
    if (
      !/^[A-Z]{2}$/.test(input.countryCode) ||
      input.locale.length > 35 ||
      (input.validUntil !== undefined &&
        input.validUntil !== null &&
        input.validUntil <= input.validFrom)
    )
      throw new ConflictException("Mansa+ snapshot scope or validity window is invalid");
    if (!isMansaPlusRuntimeSectionCollection(input.sections))
      throw new ConflictException(
        "Mansa+ snapshot contains an unsupported component or destination",
      );
  }

  private hash(sections: unknown) {
    return createHash("sha256").update(JSON.stringify(sections)).digest("hex");
  }

  private async transition(
    snapshotId: string,
    from: "DRAFT" | "CONTENT_REVIEW" | "RULE_VALIDATION",
    to: "CONTENT_REVIEW" | "RULE_VALIDATION" | "PREVIEW",
    actorUserId: string,
    reason: string,
    action: string,
    data: Record<string, unknown> = {},
  ) {
    return this.prisma.$transaction(async (database) => {
      const result = await database.mansaPlusExperienceSnapshot.updateMany({
        where: { id: snapshotId, status: from },
        data: { status: to, ...data },
      });
      if (result.count !== 1)
        throw new ConflictException("Snapshot changed or is not ready for this transition");
      await this.audit(database, snapshotId, actorUserId, `mansa_plus.snapshot.${action}`, reason);
      return this.requireSnapshot(database, snapshotId);
    });
  }

  private async requireSnapshot(
    database: Pick<PrismaService, "mansaPlusExperienceSnapshot">,
    snapshotId: string,
  ) {
    const snapshot = await database.mansaPlusExperienceSnapshot.findUnique({
      where: { id: snapshotId },
    });
    if (snapshot === null) throw new NotFoundException("Mansa+ snapshot not found");
    return snapshot;
  }

  private audit(
    database: Pick<PrismaService, "mansaPlusSnapshotAudit" | "accessAudit">,
    snapshotId: string,
    actorUserId: string,
    action: string,
    reason: string,
    details?: Record<string, unknown>,
  ) {
    return Promise.all([
      database.mansaPlusSnapshotAudit.create({
        data: {
          action,
          actorUserId,
          ...(details === undefined ? {} : { details: details as Prisma.InputJsonValue }),
          reason,
          snapshotId,
        },
      }),
      database.accessAudit.create({
        data: {
          action,
          actorUserId,
          ...(details === undefined ? {} : { details: details as Prisma.InputJsonValue }),
          reason,
          targetId: snapshotId,
          targetType: "mansa_plus_snapshot",
        },
      }),
    ]);
  }
}
