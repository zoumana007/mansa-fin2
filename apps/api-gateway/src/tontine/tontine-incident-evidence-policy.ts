import { BadRequestException, ConflictException, UnauthorizedException } from "@nestjs/common";

export const TONTINE_EVIDENCE_MAX_BYTES = 10 * 1024 * 1024;
export const TONTINE_EVIDENCE_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export const incidentEvidenceSelect = {
  id: true,
  tontineId: true,
  status: true,
  reportedByUserId: true,
  tontine: { select: { creatorUserId: true } },
  member: { select: { userId: true } },
} as const;

export function assertIncidentEvidenceAccess(
  incident: {
    status: string;
    reportedByUserId: string;
    tontine: { creatorUserId: string };
    member: { userId: string };
  } | null,
  userId: string,
): asserts incident is NonNullable<typeof incident> {
  if (
    incident === null ||
    ![incident.reportedByUserId, incident.member.userId, incident.tontine.creatorUserId].includes(
      userId,
    )
  )
    throw new UnauthorizedException("Tontine member incident evidence is unavailable");
  if (!["REPORTED", "EVIDENCE_REQUIRED", "UNDER_REVIEW"].includes(incident.status))
    throw new ConflictException("Tontine member incident cannot accept evidence");
}
export function validateIncidentDocument(input: {
  contentHash: string;
  contentType: string;
  byteSize: number;
}) {
  if (
    !/^[a-f0-9]{64}$/.test(input.contentHash) ||
    !TONTINE_EVIDENCE_TYPES.some((type) => type === input.contentType) ||
    !Number.isSafeInteger(input.byteSize) ||
    input.byteSize < 1 ||
    input.byteSize > TONTINE_EVIDENCE_MAX_BYTES
  )
    throw new BadRequestException("Invalid Tontine evidence document metadata");
}
