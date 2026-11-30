import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";

export interface LoyaltyProgramDraftInput {
  code: string;
  countryCode: string;
  name: string;
  requiresConsent: boolean;
  termsVersion: string;
  type:
    | "POINTS"
    | "CASHBACK"
    | "COUPONS"
    | "DISCOUNTS"
    | "TIERED_STATUS"
    | "PARTNER_REWARDS"
    | "MISSIONS"
    | "HYBRID";
  validFrom?: Date | null;
  validUntil?: Date | null;
}

@Injectable()
export class LoyaltyGovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.loyaltyProgram.findMany({
      orderBy: [{ updatedAt: "desc" }],
      select: {
        code: true,
        countryCode: true,
        createdAt: true,
        id: true,
        name: true,
        requiresConsent: true,
        status: true,
        termsVersion: true,
        type: true,
        updatedAt: true,
        validFrom: true,
        validUntil: true,
      },
    });
  }

  async createDraft(input: LoyaltyProgramDraftInput, actorUserId: string, reason: string) {
    this.validateInput(input);
    return this.prisma.$transaction(async (database) => {
      const program = await database.loyaltyProgram.create({
        data: { ...this.data(input), createdByUserId: actorUserId },
      });
      await this.audit(database, program.id, actorUserId, "loyalty.program.draft.created", reason);
      return program;
    });
  }

  async updateDraft(
    programId: string,
    input: LoyaltyProgramDraftInput,
    actorUserId: string,
    reason: string,
  ) {
    this.validateInput(input);
    return this.prisma.$transaction(async (database) => {
      const updated = await database.loyaltyProgram.updateMany({
        where: { id: programId, status: "DRAFT" },
        data: this.data(input),
      });
      if (updated.count !== 1)
        throw new ConflictException("Only a draft loyalty program can be updated");
      await this.audit(database, programId, actorUserId, "loyalty.program.draft.updated", reason);
      return this.requireProgram(database, programId);
    });
  }

  submit(programId: string, actorUserId: string, reason: string) {
    return this.transition(programId, "DRAFT", "REVIEW", actorUserId, reason, "submitted");
  }

  async review(programId: string, actorUserId: string, reason: string) {
    const program = await this.requireProgram(this.prisma, programId);
    if (program.createdByUserId === actorUserId)
      throw new ConflictException("Program maker cannot review it");
    return this.transition(programId, "REVIEW", "SCHEDULED", actorUserId, reason, "reviewed", {
      reviewedByUserId: actorUserId,
    });
  }

  async activate(programId: string, actorUserId: string, reason: string) {
    const program = await this.requireProgram(this.prisma, programId);
    if (program.createdByUserId === actorUserId)
      throw new ConflictException("Program maker cannot activate it");
    if (program.validFrom !== null && program.validFrom > new Date())
      throw new ConflictException("Program cannot be activated before its validity window");
    return this.transition(programId, "SCHEDULED", "ACTIVE", actorUserId, reason, "activated", {
      activatedByUserId: actorUserId,
    });
  }

  async pause(programId: string, actorUserId: string, reason: string) {
    const program = await this.requireProgram(this.prisma, programId);
    if (program.status !== "ACTIVE" && program.status !== "SCHEDULED")
      throw new ConflictException("Only an active or scheduled program can be paused");
    return this.prisma.$transaction(async (database) => {
      const updated = await database.loyaltyProgram.updateMany({
        where: { id: programId, status: program.status },
        data: { status: "PAUSED" },
      });
      if (updated.count !== 1) throw new ConflictException("Program changed before suspension");
      await this.audit(database, programId, actorUserId, "loyalty.program.paused", reason);
      return this.requireProgram(database, programId);
    });
  }

  private data(input: LoyaltyProgramDraftInput) {
    return {
      code: input.code.trim().toUpperCase(),
      countryCode: input.countryCode,
      name: input.name.trim(),
      requiresConsent: input.requiresConsent,
      termsVersion: input.termsVersion.trim(),
      type: input.type,
      validFrom: input.validFrom ?? null,
      validUntil: input.validUntil ?? null,
    };
  }

  private validateInput(input: LoyaltyProgramDraftInput) {
    if (
      !/^[A-Z0-9_-]{2,100}$/.test(input.code.trim().toUpperCase()) ||
      !/^[A-Z]{2}$/.test(input.countryCode) ||
      input.name.trim().length === 0 ||
      input.termsVersion.trim().length === 0 ||
      (input.validFrom !== null &&
        input.validFrom !== undefined &&
        Number.isNaN(input.validFrom.getTime())) ||
      (input.validUntil !== null &&
        input.validUntil !== undefined &&
        Number.isNaN(input.validUntil.getTime())) ||
      (input.validFrom !== null &&
        input.validFrom !== undefined &&
        input.validUntil !== null &&
        input.validUntil !== undefined &&
        input.validUntil <= input.validFrom)
    )
      throw new ConflictException("Loyalty program inputs are invalid");
  }

  private async transition(
    programId: string,
    from: "DRAFT" | "REVIEW" | "SCHEDULED",
    to: "REVIEW" | "SCHEDULED" | "ACTIVE",
    actorUserId: string,
    reason: string,
    action: string,
    data: Record<string, string> = {},
  ) {
    return this.prisma.$transaction(async (database) => {
      const updated = await database.loyaltyProgram.updateMany({
        where: { id: programId, status: from },
        data: { status: to, ...data },
      });
      if (updated.count !== 1)
        throw new ConflictException("Program changed or is not ready for this transition");
      await this.audit(database, programId, actorUserId, `loyalty.program.${action}`, reason);
      return this.requireProgram(database, programId);
    });
  }

  private async requireProgram(database: Pick<PrismaService, "loyaltyProgram">, programId: string) {
    const program = await database.loyaltyProgram.findUnique({ where: { id: programId } });
    if (program === null) throw new NotFoundException("Loyalty program not found");
    return program;
  }

  private audit(
    database: Pick<PrismaService, "loyaltyAudit" | "accessAudit">,
    programId: string,
    actorUserId: string,
    action: string,
    reason: string,
  ) {
    return Promise.all([
      database.loyaltyAudit.create({ data: { action, actorUserId, programId, reason } }),
      database.accessAudit.create({
        data: { action, actorUserId, reason, targetId: programId, targetType: "loyalty_program" },
      }),
    ]);
  }
}
