import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import { TontineDocumentStorageService } from "./tontine-document-storage.service.js";
import { assertIncidentDocumentContent } from "./tontine-incident-content.js";
import {
  assertIncidentEvidenceAccess,
  incidentEvidenceSelect,
  validateIncidentDocument,
} from "./tontine-incident-evidence-policy.js";

@Injectable()
export class TontineIncidentDocumentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: TontineDocumentStorageService,
  ) {}
  async downloadEvidence(
    userId: string,
    tontineReference: string,
    incidentReference: string,
    evidenceReference: string,
    complianceReview = false,
  ) {
    const incident = await this.prisma.tontineMemberIncident.findFirst({
      where: { publicReference: incidentReference, tontine: { publicReference: tontineReference } },
      select: incidentEvidenceSelect,
    });
    if (
      incident === null ||
      (!complianceReview &&
        ![
          incident.reportedByUserId,
          incident.member.userId,
          incident.tontine.creatorUserId,
        ].includes(userId))
    )
      throw new UnauthorizedException("Tontine member incident evidence is unavailable");
    // Consultation remains possible after closure; only uploading is state-restricted.
    const evidence = await this.prisma.tontineMemberIncidentEvidence.findFirst({
      where: { publicReference: evidenceReference, incidentId: incident.id },
      select: { document: true },
    });
    const document = evidence?.document;
    if (
      !document?.confirmedAt ||
      document.incidentId !== incident.id ||
      document.status !== "ATTACHED"
    )
      throw new NotFoundException("Verified Tontine evidence is unavailable");
    const byteSize = Number(document.byteSize);
    validateIncidentDocument({
      contentHash: document.contentHash,
      contentType: document.contentType,
      byteSize,
    });
    const bytes = await this.storage.readVerifiedObject(document.storageKey, {
      contentHash: document.contentHash,
      contentType: document.contentType,
      byteSize,
    });
    assertIncidentDocumentContent(bytes, document.contentType);
    await this.prisma.tontineAudit.create({
      data: {
        tontineId: incident.tontineId,
        actorUserId: userId,
        action: "tontine.member_incident.evidence_downloaded",
        details: { incidentReference, evidenceReference, complianceReview },
      },
    });
    const extension =
      document.contentType === "application/pdf"
        ? "pdf"
        : document.contentType === "image/png"
          ? "png"
          : "jpg";
    return {
      bytes,
      contentType: document.contentType,
      filename: `mansa-justificatif-tontine.${extension}`,
    };
  }
  async prepareUpload(
    userId: string,
    tontineReference: string,
    incidentReference: string,
    input: { contentHash: string; contentType: string; byteSize: number },
  ) {
    validateIncidentDocument(input);
    return this.prisma.$transaction(
      async (database) => {
        const incident = await database.tontineMemberIncident.findFirst({
          where: {
            publicReference: incidentReference,
            tontine: { publicReference: tontineReference },
          },
          select: incidentEvidenceSelect,
        });
        assertIncidentEvidenceAccess(incident, userId);
        const documentReference = `tnid_${randomUUID().replaceAll("-", "")}`;
        const storageKey = `tontine-incidents/${incident.id}/${documentReference}`;
        const expiresAt = new Date(Date.now() + 300_000);
        const uploadUrl = await this.storage.createUploadUrl(
          storageKey,
          input.contentType,
          input.contentHash,
          input.byteSize,
        );
        await database.tontineIncidentDocument.create({
          data: {
            publicReference: documentReference,
            incidentId: incident.id,
            uploadedByUserId: userId,
            storageKey,
            contentHash: input.contentHash,
            contentType: input.contentType,
            byteSize: BigInt(input.byteSize),
            uploadExpiresAt: expiresAt,
          },
        });
        await database.tontineAudit.create({
          data: {
            tontineId: incident.tontineId,
            actorUserId: userId,
            action: "tontine.member_incident.document_upload_prepared",
            details: {
              incidentReference,
              documentReference,
              byteSize: input.byteSize,
              contentType: input.contentType,
            },
          },
        });
        return {
          documentReference,
          uploadUrl,
          expiresAt,
          method: "PUT" as const,
          headers: {
            "Content-Type": input.contentType,
            "x-amz-checksum-sha256": Buffer.from(input.contentHash, "hex").toString("base64"),
            "x-amz-server-side-encryption": "AES256",
            "If-None-Match": "*",
          },
          status: "PENDING_UPLOAD" as const,
        };
      },
      { isolationLevel: "Serializable" },
    );
  }
  async confirmUpload(
    userId: string,
    tontineReference: string,
    incidentReference: string,
    documentReference: string,
  ) {
    const where = {
      publicReference: documentReference,
      uploadedByUserId: userId,
      incident: {
        publicReference: incidentReference,
        tontine: { publicReference: tontineReference },
      },
    };
    const document = await this.prisma.tontineIncidentDocument.findFirst({ where });
    if (document === null) throw new NotFoundException("Tontine evidence document is unavailable");
    const incident = await this.prisma.tontineMemberIncident.findFirst({
      where: { id: document.incidentId },
      select: incidentEvidenceSelect,
    });
    assertIncidentEvidenceAccess(incident, userId);
    if (document.status !== "PENDING_UPLOAD") return { documentReference, status: document.status };
    if (document.uploadExpiresAt <= new Date())
      throw new ConflictException("Tontine evidence upload expired");
    const metadata = await this.storage.getObjectMetadata(document.storageKey);
    if (
      metadata.byteSize !== Number(document.byteSize) ||
      metadata.contentType !== document.contentType ||
      metadata.checksumSha256 !== Buffer.from(document.contentHash, "hex").toString("base64") ||
      metadata.encryption !== "AES256"
    )
      throw new ConflictException("Tontine evidence object does not match its registered metadata");
    const byteSize = Number(document.byteSize);
    validateIncidentDocument({
      contentHash: document.contentHash,
      contentType: document.contentType,
      byteSize,
    });
    const bytes = await this.storage.readVerifiedObject(document.storageKey, {
      contentHash: document.contentHash,
      contentType: document.contentType,
      byteSize,
    });
    assertIncidentDocumentContent(bytes, document.contentType);
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (database) => {
          const current = await database.tontineMemberIncident.findFirst({
            where: { id: document.incidentId },
            select: incidentEvidenceSelect,
          });
          assertIncidentEvidenceAccess(current, userId);
          const confirmed = await database.tontineIncidentDocument.updateMany({
            where: {
              ...where,
              status: "PENDING_UPLOAD",
              uploadExpiresAt: { gt: new Date() },
              contentHash: document.contentHash,
              contentType: document.contentType,
              byteSize: document.byteSize,
              storageKey: document.storageKey,
            },
            data: { status: "UPLOADED", confirmedAt: new Date() },
          });
          if (confirmed.count !== 1) {
            const replay = await database.tontineIncidentDocument.findFirst({ where });
            if (
              replay?.confirmedAt &&
              ["UPLOADED", "ATTACHED"].includes(replay.status) &&
              replay.contentHash === document.contentHash &&
              replay.contentType === document.contentType &&
              replay.byteSize === document.byteSize &&
              replay.storageKey === document.storageKey
            )
              return { documentReference, status: replay.status };
            throw new ConflictException("Tontine evidence upload changed concurrently");
          }
          await database.tontineAudit.create({
            data: {
              tontineId: current.tontineId,
              actorUserId: userId,
              action: "tontine.member_incident.document_upload_confirmed",
              details: { incidentReference, documentReference, contentValidation: "signature-v1" },
            },
          });
          return { documentReference, status: "UPLOADED" as const };
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }
}
