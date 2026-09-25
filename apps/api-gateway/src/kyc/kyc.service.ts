import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import type {
  ConfirmKycDocumentUploadDto,
  RegisterKycDocumentDto,
  RequestKycDocumentUploadDto,
  ReviewKycDto,
  StartKycDto,
  SubmitKycDto,
} from "./dto/kyc.dto.js";
import { KycDocumentStorageService } from "./kyc-document-storage.service.js";
import type {
  ClientKycProfileSnapshot,
  ClientKycRuntimeResponse,
  KycClientState,
} from "./kyc-runtime.js";

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage?: KycDocumentStorageService,
  ) {}

  getSelf(userId: string) {
    return this.prisma.kycProfile.findUnique({ where: { userId } });
  }

  async getClientRuntime(userId: string): Promise<ClientKycRuntimeResponse> {
    const profile = await this.prisma.kycProfile.findUnique({ where: { userId } });
    if (profile === null) {
      return {
        schemaVersion: 1,
        state: "START",
        providerConfigured: false,
        providerCaptureAvailable: false,
        profile: null,
        allowedActions: ["START", "REFRESH", "CONTACT_SUPPORT"],
        message: "La vérification d’identité n’est pas encore démarrée.",
      };
    }

    const state = toClientState(profile.status);
    const snapshot: ClientKycProfileSnapshot = {
      countryCode: profile.countryCode,
      level: profile.level,
      requestedLevel: profile.requestedLevel,
      status: profile.status,
      decisionReason: profile.decisionReason,
      submittedAt: profile.submittedAt?.toISOString() ?? null,
      reviewedAt: profile.reviewedAt?.toISOString() ?? null,
      expiresAt: profile.expiresAt?.toISOString() ?? null,
    };

    return {
      schemaVersion: 1,
      state,
      providerConfigured: false,
      providerCaptureAvailable: false,
      profile: snapshot,
      allowedActions: actionsForState(state),
      message: messageForState(state, profile.decisionReason),
    };
  }

  async start(input: StartKycDto, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { countryCode: true },
    });
    if (user === null) throw new NotFoundException("User not found");
    if (user.countryCode !== null && user.countryCode !== input.countryCode)
      throw new BadRequestException("KYC country must match user country");
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.kycProfile.upsert({
        where: { userId },
        create: {
          userId,
          countryCode: input.countryCode,
          requestedLevel: input.requestedLevel,
          status: "IN_PROGRESS",
        },
        update: {
          requestedLevel: input.requestedLevel,
          status: "IN_PROGRESS",
          version: { increment: 1 },
        },
      });
      await tx.kycAudit.create({
        data: { profileId: profile.id, actorUserId: userId, action: "kyc.start" },
      });
      return profile;
    });
  }

  async submit(input: SubmitKycDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.kycProfile.findUnique({ where: { userId } });
      if (profile === null) throw new NotFoundException("KYC profile not found");
      if (!["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED", "REJECTED"].includes(profile.status))
        throw new ConflictException("KYC profile cannot be submitted");
      const updated = await tx.kycProfile.update({
        where: { id: profile.id },
        data: {
          status: "SUBMITTED",
          providerReference: input.providerReference,
          submittedAt: new Date(),
          decisionReason: null,
          version: { increment: 1 },
        },
      });
      await tx.kycAudit.create({
        data: { profileId: profile.id, actorUserId: userId, action: "kyc.submit" },
      });
      return updated;
    });
  }

  async registerDocument(input: RegisterKycDocumentDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.kycProfile.findUnique({ where: { userId } });
      if (profile === null || !["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"].includes(profile.status))
        throw new ConflictException("KYC profile cannot accept documents");
      const document = await tx.kycDocument.create({
        data: {
          profileId: profile.id, kind: input.kind, countryCode: profile.countryCode,
          storageKey: `kyc/${profile.id}/${randomUUID()}`,
          contentHash: "0".repeat(64), contentType: "application/octet-stream", byteSize: 0n,
          status: "PENDING_UPLOAD",
        },
      });
      await tx.kycDocumentAudit.create({ data: { documentId: document.id, actorUserId: userId, action: "kyc.document.registered" } });
      return { id: document.id, kind: document.kind, status: document.status };
    });
  }

  async requestDocumentUploadUrl(
    documentId: string,
    input: RequestKycDocumentUploadDto,
    userId: string,
  ) {
    if (this.storage === undefined)
      throw new ConflictException("KYC document storage is unavailable");
    const document = await this.prisma.kycDocument.findFirst({
      where: { id: documentId, profile: { userId }, status: "PENDING_UPLOAD" },
      select: { id: true, storageKey: true },
    });
    if (document === null) throw new NotFoundException("KYC document upload not found");
    const uploadUrl = await this.storage.createUploadUrl(document.storageKey, input.contentType, input.contentHash);
    await this.prisma.kycDocumentAudit.create({
      data: { documentId: document.id, actorUserId: userId, action: "kyc.document.upload_url_issued" },
    });
    return { documentId: document.id, uploadUrl, expiresAt: new Date(Date.now() + 300_000).toISOString() };
  }

  async confirmDocumentUpload(
    documentId: string,
    input: ConfirmKycDocumentUploadDto,
    userId: string,
  ) {
    if (this.storage === undefined)
      throw new ConflictException("KYC document storage is unavailable");
    const document = await this.prisma.kycDocument.findFirst({
      where: { id: documentId, profile: { userId }, status: "PENDING_UPLOAD" },
      select: { id: true, storageKey: true },
    });
    if (document === null) throw new NotFoundException("KYC document upload not found");
    const object = await this.storage.getObjectMetadata(document.storageKey);
    if (
      object.contentType !== input.contentType
      || object.byteSize !== input.byteSize
      || object.checksumSha256 !== sha256HexToBase64(input.contentHash)
    )
      throw new BadRequestException("KYC document metadata does not match the uploaded object");
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.kycDocument.updateMany({
        where: { id: document.id, status: "PENDING_UPLOAD" },
        data: {
          status: "CAPTURED",
          contentType: input.contentType,
          contentHash: input.contentHash.toLowerCase(),
          byteSize: BigInt(input.byteSize),
          capturedAt: new Date(),
          version: { increment: 1 },
        },
      });
      if (result.count !== 1) throw new ConflictException("KYC document was modified concurrently");
      await tx.kycDocumentAudit.create({
        data: {
          documentId: document.id,
          actorUserId: userId,
          action: "kyc.document.upload_confirmed",
          details: { contentType: input.contentType, byteSize: input.byteSize },
        },
      });
      return { id: document.id, status: "CAPTURED" as const };
    });
  }

  async submitDocuments(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.kycProfile.findUnique({ where: { userId }, include: { documents: true } });
      if (profile === null || !["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"].includes(profile.status))
        throw new ConflictException("KYC profile cannot be submitted");
      if (profile.documents.length === 0 || profile.documents.some((document) => document.status !== "CAPTURED"))
        throw new BadRequestException("All KYC documents must be securely uploaded before submission");
      const now = new Date();
      await tx.kycDocument.updateMany({ where: { profileId: profile.id, status: "CAPTURED" }, data: { status: "SUBMITTED", submittedAt: now } });
      const updated = await tx.kycProfile.update({ where: { id: profile.id }, data: { status: "MANUAL_REVIEW", submittedAt: now, providerReference: "MANSA_SELF_HOSTED", version: { increment: 1 } } });
      await tx.kycAudit.create({ data: { profileId: profile.id, actorUserId: userId, action: "kyc.manual_review.submit" } });
      return updated;
    });
  }

  list() {
    return this.prisma.kycProfile.findMany({ orderBy: { updatedAt: "desc" }, take: 100 });
  }

  listAudit() {
    return this.prisma.kycAudit.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }

  async review(id: string, input: ReviewKycDto, actorUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.kycProfile.findUnique({ where: { id } });
      if (profile === null) throw new NotFoundException("KYC profile not found");
      if (!["SUBMITTED", "AUTOMATIC_REVIEW", "MANUAL_REVIEW"].includes(profile.status))
        throw new ConflictException("KYC profile is not reviewable");
      const level = input.decision === "APPROVED" ? profile.requestedLevel : profile.level;
      const result = await tx.kycProfile.updateMany({
        where: { id, version: input.expectedVersion },
        data: {
          status: input.decision,
          level,
          decisionReason: input.reason,
          reviewedAt: new Date(),
          expiresAt: input.expiresAt === undefined ? null : new Date(input.expiresAt),
          version: { increment: 1 },
        },
      });
      if (result.count !== 1) throw new ConflictException("KYC profile was modified concurrently");
      const updated = await tx.kycProfile.findUniqueOrThrow({ where: { id } });
      if (input.decision === "APPROVED") {
        const walletLevel =
          level === "LEVEL_1" ? "BASIC" : level === "LEVEL_2" ? "VERIFIED" : "ENHANCED";
        await tx.wallet.updateMany({
          where: { ownerUserId: profile.userId, status: { not: "CLOSED" } },
          data: {
            verificationLevel: walletLevel,
            status: "LIMITED",
            statusReason: "KYC approved",
            version: { increment: 1 },
          },
        });
      }
      await tx.kycAudit.create({
        data: {
          profileId: id,
          actorUserId,
          action: `kyc.review.${input.decision.toLowerCase()}`,
          reason: input.reason,
          details: { level, previousVersion: input.expectedVersion, version: updated.version },
        },
      });
      return updated;
    });
  }
}

function sha256HexToBase64(value: string) {
  return Buffer.from(value, "hex").toString("base64");
}

function toClientState(status: string): KycClientState {
  if (status === "NOT_STARTED") return "START";
  if (status === "IN_PROGRESS") return "WAITING_PROVIDER";
  if (["SUBMITTED", "AUTOMATIC_REVIEW", "MANUAL_REVIEW"].includes(status)) return "UNDER_REVIEW";
  if (["ADDITIONAL_INFORMATION_REQUIRED", "REJECTED", "EXPIRED"].includes(status))
    return "ACTION_REQUIRED";
  if (status === "APPROVED") return "APPROVED";
  if (status === "SUSPENDED") return "SUSPENDED";
  return "UNAVAILABLE";
}

function actionsForState(state: KycClientState): ClientKycRuntimeResponse["allowedActions"] {
  if (state === "START") return ["START", "REFRESH", "CONTACT_SUPPORT"];
  if (state === "ACTION_REQUIRED") return ["RESTART", "REFRESH", "CONTACT_SUPPORT"];
  return ["REFRESH", "CONTACT_SUPPORT"];
}

function messageForState(state: KycClientState, reason: string | null): string {
  if (state === "START") return "La vérification d’identité peut être démarrée.";
  if (state === "WAITING_PROVIDER")
    return "Le dossier est ouvert. Le fournisseur KYC sécurisé doit encore être raccordé avant toute capture de document ou selfie.";
  if (state === "UNDER_REVIEW") return "Votre vérification a été soumise et est en cours d’examen.";
  if (state === "ACTION_REQUIRED")
    return reason ?? "Une action complémentaire est requise pour poursuivre la vérification.";
  if (state === "APPROVED") return "Votre identité est vérifiée pour le niveau approuvé.";
  if (state === "SUSPENDED")
    return reason ?? "La vérification d’identité est suspendue. Contactez l’assistance Mansa.";
  return "Le parcours KYC n’est pas disponible dans son état actuel.";
}
