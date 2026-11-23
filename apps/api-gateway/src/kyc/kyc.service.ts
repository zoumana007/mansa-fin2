import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import type {
  ConfirmKycDocumentUploadDto,
  RegisterKycDocumentDto,
  RequestKycDocumentUploadDto,
  PrepareManualKycDocumentDto,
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
    const manualUploadAvailable = this.storage?.secureUploadsConfigured === true;
    const needsMoreEvidence = profile.status === "ADDITIONAL_INFORMATION_REQUIRED";
    const allowedActions = actionsForState(state).filter(
      (action) => !needsMoreEvidence || action !== "RESTART",
    );
    if (manualUploadAvailable && (profile.status === "IN_PROGRESS" || needsMoreEvidence)) {
      allowedActions.push("UPLOAD_DOCUMENTS");
    }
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
      manualUploadAvailable,
      profile: snapshot,
      allowedActions,
      message:
        manualUploadAvailable && state === "WAITING_PROVIDER"
          ? "Joignez la pièce d’identité pour soumettre le dossier à une revue manuelle."
          : messageForState(state, profile.decisionReason),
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
    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.kycProfile.findUnique({ where: { userId } });
        if (existing?.status === "IN_PROGRESS") return existing;
        if (existing !== null && !["NOT_STARTED", "REJECTED", "EXPIRED"].includes(existing.status))
          throw new ConflictException("KYC profile cannot be restarted");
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
      },
      { isolationLevel: "Serializable" },
    );
  }

  async submit(input: SubmitKycDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.kycProfile.findUnique({ where: { userId } });
      if (profile === null) throw new NotFoundException("KYC profile not found");
      if (!["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED", "REJECTED"].includes(profile.status))
        throw new ConflictException("KYC profile cannot be submitted");
      if (
        profile.providerReference !== input.providerReference ||
        profile.providerReference === "MANSA_SELF_HOSTED"
      )
        throw new ConflictException("KYC provider session is not confirmed");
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
      if (
        profile === null ||
        !["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"].includes(profile.status)
      )
        throw new ConflictException("KYC profile cannot accept documents");
      const document = await tx.kycDocument.create({
        data: {
          profileId: profile.id,
          kind: input.kind,
          countryCode: profile.countryCode,
          storageKey: `kyc/${profile.id}/${randomUUID()}`,
          contentHash: "0".repeat(64),
          contentType: "application/octet-stream",
          byteSize: 0n,
          status: "PENDING_UPLOAD",
        },
      });
      await tx.kycDocumentAudit.create({
        data: { documentId: document.id, actorUserId: userId, action: "kyc.document.registered" },
      });
      return { id: document.id, kind: document.kind, status: document.status };
    });
  }

  listSelfDocuments(userId: string) {
    return this.prisma.kycDocument.findMany({
      where: { profile: { userId }, status: { not: "REMOVED" } },
      select: { id: true, kind: true, status: true },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
  }

  async removeSelfDocument(userId: string, id: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const result = await tx.kycDocument.updateMany({
          where: {
            id,
            profile: { userId, status: { in: ["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"] } },
            status: { in: ["PENDING_UPLOAD", "CAPTURED"] },
          },
          data: { status: "REMOVED", version: { increment: 1 } },
        });
        if (result.count !== 1) throw new ConflictException("KYC document cannot be removed");
        await tx.kycDocumentAudit.create({
          data: { documentId: id, actorUserId: userId, action: "kyc.document.removed_from_draft" },
        });
        return { id, status: "REMOVED" as const };
      },
      { isolationLevel: "Serializable" },
    );
  }

  listReviewDocuments(profileId: string) {
    return this.prisma.kycDocument.findMany({
      where: { profileId, status: { in: ["SUBMITTED", "UNDER_REVIEW", "ACCEPTED", "REJECTED"] } },
      select: { id: true, kind: true, status: true },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
  }

  async readReviewDocument(profileId: string, id: string, actorUserId: string) {
    const storage = this.requireStorage();
    const document = await this.prisma.kycDocument.findFirst({
      where: {
        id,
        profileId,
        status: { in: ["SUBMITTED", "UNDER_REVIEW", "ACCEPTED", "REJECTED"] },
      },
    });
    if (document === null || document.byteSize < 1n || document.byteSize > 10485760n)
      throw new NotFoundException("KYC review document not found");
    const bytes = await storage.readVerifiedObject(document.storageKey, {
      contentHash: document.contentHash,
      contentType: document.contentType,
      byteSize: Number(document.byteSize),
    });
    if (!isKycDocumentSignature(bytes, document.contentType))
      throw new BadRequestException("KYC document file type could not be confirmed");
    await this.prisma.kycDocumentAudit.create({
      data: { documentId: id, actorUserId, action: "kyc.document.opened_for_review" },
    });
    return { bytes, contentType: document.contentType };
  }

  private requireStorage() {
    if (this.storage?.secureUploadsConfigured !== true)
      throw new ServiceUnavailableException("KYC document storage is unavailable");
    return this.storage;
  }

  async prepareManualDocument(input: PrepareManualKycDocumentDto, userId: string) {
    this.requireStorage();
    const contentHash = input.contentHash.toLowerCase();
    const document = await this.prisma.$transaction(
      async (tx) => {
        const profile = await tx.kycProfile.findUnique({ where: { userId } });
        if (
          profile === null ||
          !["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"].includes(profile.status)
        )
          throw new ConflictException("KYC profile cannot accept documents");
        const existing = await tx.kycDocument.findFirst({
          where: {
            profileId: profile.id,
            kind: input.kind,
            contentHash,
            contentType: input.contentType,
            byteSize: BigInt(input.byteSize),
            status: { in: ["PENDING_UPLOAD", "CAPTURED"] },
          },
          orderBy: { createdAt: "desc" },
        });
        if (existing !== null) return existing;
        const created = await tx.kycDocument.create({
          data: {
            profileId: profile.id,
            kind: input.kind,
            countryCode: profile.countryCode,
            storageKey: `kyc/${profile.id}/${randomUUID()}`,
            contentHash,
            contentType: input.contentType,
            byteSize: BigInt(input.byteSize),
            status: "PENDING_UPLOAD",
          },
        });
        await tx.kycDocumentAudit.create({
          data: { documentId: created.id, actorUserId: userId, action: "kyc.document.registered" },
        });
        return created;
      },
      { isolationLevel: "Serializable" },
    );
    if (document.status === "CAPTURED")
      return { documentId: document.id, status: "CAPTURED" as const };
    return {
      ...(await this.requestDocumentUploadUrl(
        document.id,
        {
          contentHash,
          contentType: input.contentType,
          byteSize: input.byteSize,
        },
        userId,
      )),
      status: "PENDING_UPLOAD" as const,
    };
  }

  async requestDocumentUploadUrl(
    documentId: string,
    input: RequestKycDocumentUploadDto,
    userId: string,
  ) {
    const storage = this.requireStorage();
    const document = await this.prisma.kycDocument.findFirst({
      where: {
        id: documentId,
        profile: { userId, status: { in: ["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"] } },
        status: "PENDING_UPLOAD",
      },
      select: { id: true, storageKey: true, contentHash: true, contentType: true, byteSize: true },
    });
    if (document === null) throw new NotFoundException("KYC document upload not found");
    if (
      document.byteSize > 0n &&
      (document.contentHash !== input.contentHash.toLowerCase() ||
        document.contentType !== input.contentType ||
        document.byteSize !== BigInt(input.byteSize))
    )
      throw new BadRequestException("KYC document upload differs from its registered contents");
    const uploadUrl = await storage.createUploadUrl(
      document.storageKey,
      input.contentType,
      input.contentHash,
      input.byteSize,
    );
    await this.prisma.kycDocumentAudit.create({
      data: {
        documentId: document.id,
        actorUserId: userId,
        action: "kyc.document.upload_url_issued",
      },
    });
    return {
      documentId: document.id,
      uploadUrl,
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
      headers: {
        "Content-Type": input.contentType,
        "x-amz-checksum-sha256": sha256HexToBase64(input.contentHash),
        "x-amz-server-side-encryption": "AES256",
        "If-None-Match": "*",
      },
    };
  }

  async confirmDocumentUpload(
    documentId: string,
    input: ConfirmKycDocumentUploadDto,
    userId: string,
  ) {
    const storage = this.requireStorage();
    const document = await this.prisma.kycDocument.findFirst({
      where: {
        id: documentId,
        profile: { userId, status: { in: ["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"] } },
        status: { in: ["PENDING_UPLOAD", "CAPTURED"] },
      },
      select: {
        id: true,
        storageKey: true,
        status: true,
        contentHash: true,
        contentType: true,
        byteSize: true,
      },
    });
    if (document === null) throw new NotFoundException("KYC document upload not found");
    if (
      document.byteSize > 0n &&
      (document.contentHash !== input.contentHash.toLowerCase() ||
        document.contentType !== input.contentType ||
        document.byteSize !== BigInt(input.byteSize))
    )
      throw new BadRequestException(
        "KYC document confirmation differs from its registered contents",
      );
    if (document.status === "CAPTURED") return { id: document.id, status: "CAPTURED" as const };
    const bytes = await storage.readVerifiedObject(document.storageKey, {
      contentHash: input.contentHash.toLowerCase(),
      contentType: input.contentType,
      byteSize: input.byteSize,
    });
    if (!isKycDocumentSignature(bytes, input.contentType))
      throw new BadRequestException("KYC document file type could not be confirmed");
    return this.prisma.$transaction(
      async (tx) => {
        const result = await tx.kycDocument.updateMany({
          where: {
            id: document.id,
            status: "PENDING_UPLOAD",
            profile: { userId, status: { in: ["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"] } },
          },
          data: {
            status: "CAPTURED",
            contentType: input.contentType,
            contentHash: input.contentHash.toLowerCase(),
            byteSize: BigInt(input.byteSize),
            capturedAt: new Date(),
            version: { increment: 1 },
          },
        });
        if (result.count !== 1)
          throw new ConflictException("KYC document was modified concurrently");
        await tx.kycDocumentAudit.create({
          data: {
            documentId: document.id,
            actorUserId: userId,
            action: "kyc.document.upload_confirmed",
            details: { contentType: input.contentType, byteSize: input.byteSize },
          },
        });
        return { id: document.id, status: "CAPTURED" as const };
      },
      { isolationLevel: "Serializable" },
    );
  }

  async submitDocuments(userId: string) {
    this.requireStorage();
    return this.prisma.$transaction(
      async (tx) => {
        const profile = await tx.kycProfile.findUnique({
          where: { userId },
          include: { documents: true },
        });
        if (
          profile?.status === "MANUAL_REVIEW" &&
          profile.providerReference === "MANSA_SELF_HOSTED"
        )
          return profile;
        if (
          profile === null ||
          !["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"].includes(profile.status)
        )
          throw new ConflictException("KYC profile cannot be submitted");
        const captured = profile.documents.filter((document) => document.status === "CAPTURED");
        const kinds = new Set(captured.map((document) => document.kind));
        if (
          captured.length === 0 ||
          (!kinds.has("PASSPORT") &&
            !(kinds.has("IDENTITY_FRONT") && kinds.has("IDENTITY_BACK")) &&
            profile.status !== "ADDITIONAL_INFORMATION_REQUIRED")
        )
          throw new BadRequestException(
            "KYC submission requires a passport or both sides of an identity document",
          );
        const now = new Date();
        await tx.kycDocument.updateMany({
          where: { profileId: profile.id, status: "CAPTURED" },
          data: { status: "SUBMITTED", submittedAt: now },
        });
        const updated = await tx.kycProfile.update({
          where: { id: profile.id },
          data: {
            status: "MANUAL_REVIEW",
            submittedAt: now,
            decisionReason: null,
            providerReference: "MANSA_SELF_HOSTED",
            version: { increment: 1 },
          },
        });
        await tx.kycAudit.create({
          data: { profileId: profile.id, actorUserId: userId, action: "kyc.manual_review.submit" },
        });
        return updated;
      },
      { isolationLevel: "Serializable" },
    );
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
      if (
        profile.providerReference === "MANSA_SELF_HOSTED" &&
        (input.decision === "APPROVED" || input.decision === "REJECTED")
      ) {
        await tx.kycDocument.updateMany({
          where: { profileId: id, status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
          data: {
            status: input.decision === "APPROVED" ? "ACCEPTED" : "REJECTED",
            reviewedAt: updated.reviewedAt,
            version: { increment: 1 },
          },
        });
      }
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

export function isKycDocumentSignature(bytes: Buffer, contentType: string) {
  if (contentType === "application/pdf") return bytes.subarray(0, 5).equals(Buffer.from("%PDF-"));
  if (contentType === "image/png")
    return bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  if (contentType === "image/jpeg")
    return bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
  return false;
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
