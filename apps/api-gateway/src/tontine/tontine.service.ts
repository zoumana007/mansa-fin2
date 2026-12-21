import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import {
  isSerializationConflict,
  withSerializationRetry,
} from "../database/serialization-retry.js";
import {
  executeFinancialIdempotency,
  requireIdempotencyKey,
} from "../database/financial-idempotency.js";
import { NotificationService } from "../notification/notification.service.js";
import { LedgerService } from "../ledger/ledger.service.js";
import { isPostedLedgerResult } from "../ledger/ledger-policy.js";
import { hasSufficientExactLedgerBalance, ledgerBalanceSum } from "../ledger/ledger-balance.js";
import { assessTontineBeneficiaries } from "./tontine-beneficiary-policy.js";
import { buildTontineCalendar } from "./tontine-calendar.js";
import { assessReplacementContributions } from "./tontine-replacement-assessment.js";
import { replacementParticipationHash } from "./tontine-replacement-participation.js";
import { replacementCommitmentHash } from "./tontine-replacement-commitment.js";
import {
  assertIncidentEvidenceAccess,
  incidentEvidenceSelect,
} from "./tontine-incident-evidence-policy.js";
import { planReplacementTransfer } from "./tontine-replacement-transfer.js";
import { Prisma } from "../generated/prisma/client.js";

const beneficiaryMemberSelect = {
  id: true,
  userId: true,
  status: true,
  user: { select: { kycProfile: { select: { status: true, expiresAt: true } } } },
} as const;
export const beneficiaryRoundSelect = {
  beneficiaryAllocationSnapshot: true,
  beneficiaryMember: { select: beneficiaryMemberSelect },
  beneficiaryParticipationShare: {
    select: {
      status: true,
      holders: {
        select: {
          allocationBps: true,
          acceptedAt: true,
          member: { select: beneficiaryMemberSelect },
        },
      },
    },
  },
} as const;
export const contributionEvidenceSelect = {
  publicReference: true,
  status: true,
  amountBase: true,
  amountDue: true,
  dueAt: true,
  confirmedAt: true,
  ledgerTransactionId: true,
  sourceWallet: { select: { ledgerAccountId: true } },
} as const;
const collectionContextSelect = {
  id: true,
  publicReference: true,
  status: true,
  currencyCode: true,
  countryCode: true,
  environment: true,
  collectionLedgerAccountId: true,
} as const;

const types = new Set([
  "ROTATING_STANDARD",
  "ROTATING_FLEXIBLE",
  "SAVINGS_POOL",
  "GOAL_BASED_GROUP",
  "ORGANIZATION_TONTINE",
  "FAMILY_TONTINE",
  "COMMUNITY_TONTINE",
  "OTHER_ALLOWED",
]);
const frequencies = new Set(["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM_SCHEDULE"]);
const rotations = new Set([
  "FIXED_ORDER",
  "RANDOMIZED_BEFORE_START",
  "MEMBER_VOTE_BEFORE_START",
  "ADMIN_PROPOSED_MEMBER_APPROVED",
  "CUSTOM_ALLOWED_POLICY",
]);
const disputeTypes = new Set([
  "CONTRIBUTION_CONTESTED",
  "LATE_STATUS_CONTESTED",
  "ROTATION_ORDER_CONTESTED",
  "REPLACEMENT_CONTESTED",
  "PAYOUT_NOT_RECEIVED",
  "AMOUNT_ERROR",
  "SUSPECTED_FRAUD",
  "EARLY_CLOSURE",
  "OTHER_ALLOWED",
]);

export interface TontineShareCalendarInput {
  publicReference: string;
  holders: { memberId: string; allocationBps: number }[];
}
export function calculateTontineShareCalendar(
  contributionAmount: bigint,
  shares: readonly TontineShareCalendarInput[],
) {
  if (
    contributionAmount <= 0n ||
    shares.length === 0 ||
    new Set(shares.map((share) => share.publicReference)).size !== shares.length
  )
    throw new BadRequestException("Tontine share calendar is invalid");
  const contributionByMember = new Map<string, bigint>();
  for (const share of shares) {
    if (
      new Set(share.holders.map((holder) => holder.memberId)).size !== share.holders.length ||
      share.holders.some(
        (holder) =>
          !Number.isInteger(holder.allocationBps) ||
          holder.allocationBps <= 0 ||
          holder.allocationBps > 10_000,
      )
    )
      throw new BadRequestException("Tontine share holders are invalid");
    if (
      share.holders.length === 0 ||
      share.holders.reduce((sum, holder) => sum + holder.allocationBps, 0) !== 10_000
    )
      throw new BadRequestException("Tontine share allocation must equal 100 percent");
    for (const holder of share.holders) {
      const numerator = contributionAmount * BigInt(holder.allocationBps);
      if (numerator % 10_000n !== 0n)
        throw new ConflictException(
          "Tontine share allocation cannot be represented exactly in the configured currency",
        );
      contributionByMember.set(
        holder.memberId,
        (contributionByMember.get(holder.memberId) ?? 0n) + numerator / 10_000n,
      );
    }
  }
  return {
    grossAmountPerRound: contributionAmount * BigInt(shares.length),
    contributionByMember: [...contributionByMember.entries()].map(([memberId, amountBase]) => ({
      memberId,
      amountBase,
    })),
  };
}

function randomizeBeforeStart<T>(items: readonly T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const otherIndex = randomInt(index + 1);
    const current = shuffled[index];
    shuffled[index] = shuffled[otherIndex] as T;
    shuffled[otherIndex] = current as T;
  }
  return shuffled;
}

function quorumVoters(rule: unknown): string[] {
  if (typeof rule !== "object" || rule === null || !("eligibleVoterUserIds" in rule)) return [];
  const candidate = (rule as { eligibleVoterUserIds?: unknown }).eligibleVoterUserIds;
  return Array.isArray(candidate) && candidate.every((value) => typeof value === "string")
    ? candidate
    : [];
}

function replacementPayload(payload: unknown): {
  candidateUserId: string;
  exitRequestReference: string;
  exitingMemberId: string;
  participationSnapshotHash: string | null;
} | null {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("candidateUserId" in payload) ||
    !("exitRequestReference" in payload)
  )
    return null;
  const candidateUserId = payload.candidateUserId;
  const exitRequestReference = payload.exitRequestReference;
  const exitingMemberId = "exitingMemberId" in payload ? payload.exitingMemberId : null;
  const participationSnapshotHash =
    "participationSnapshotHash" in payload ? payload.participationSnapshotHash : null;
  if (
    participationSnapshotHash !== null &&
    (typeof participationSnapshotHash !== "string" ||
      !/^[a-f0-9]{64}$/.test(participationSnapshotHash))
  )
    return null;
  return typeof candidateUserId === "string" &&
    candidateUserId.trim().length > 0 &&
    typeof exitRequestReference === "string" &&
    exitRequestReference.trim().length > 0 &&
    typeof exitingMemberId === "string" &&
    exitingMemberId.trim().length > 0
    ? { candidateUserId, exitRequestReference, exitingMemberId, participationSnapshotHash }
    : null;
}

function rotationSwapPayload(
  payload: unknown,
): { firstMemberId: string; secondMemberId: string } | null {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("firstMemberId" in payload) ||
    !("secondMemberId" in payload)
  )
    return null;
  const firstMemberId = payload.firstMemberId;
  const secondMemberId = payload.secondMemberId;
  return typeof firstMemberId === "string" && typeof secondMemberId === "string"
    ? { firstMemberId, secondMemberId }
    : null;
}

function roundDueDatePayload(
  payload: unknown,
): { roundNumber: number; newDueAt: string; previousDueAt: string } | null {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("roundNumber" in payload) ||
    !("newDueAt" in payload) ||
    !("previousDueAt" in payload)
  )
    return null;
  const roundNumber = payload.roundNumber;
  const newDueAt = payload.newDueAt;
  const previousDueAt = payload.previousDueAt;
  return typeof roundNumber === "number" &&
    Number.isInteger(roundNumber) &&
    roundNumber > 0 &&
    typeof newDueAt === "string" &&
    typeof previousDueAt === "string" &&
    Number.isFinite(Date.parse(previousDueAt))
    ? { roundNumber, newDueAt, previousDueAt }
    : null;
}
function initialRotationPayload(payload: unknown): { memberIds: string[] } | null {
  if (typeof payload !== "object" || payload === null || !("memberIds" in payload)) return null;
  const memberIds = (payload as { memberIds?: unknown }).memberIds;
  return Array.isArray(memberIds) &&
    memberIds.length > 0 &&
    memberIds.every((value) => typeof value === "string")
    ? { memberIds }
    : null;
}

interface ContributionPricing {
  feeAmount: bigint;
  taxAmount: bigint;
  commissionAmount: bigint;
  feeRevenueLedgerAccountId: string;
  taxLedgerAccountId: string | null;
  commissionLedgerAccountId: string | null;
}

const activationKycSelect = { countryCode: true, status: true, expiresAt: true } as const;

function activationEligibility(
  members: readonly {
    termsVersionAccepted: string | null;
    termsAcceptedAt: Date | null;
    user: { kycProfile: { countryCode: string; status: string; expiresAt: Date | null } | null };
  }[],
  termsVersion: string,
  countryCode: string,
  now: Date,
) {
  return {
    currentMemberConsentReady:
      members.length > 0 &&
      members.every(
        (member) => member.termsAcceptedAt !== null && member.termsVersionAccepted === termsVersion,
      ),
    currentMemberKycReady:
      members.length > 0 &&
      members.every((member) => {
        const profile = member.user.kycProfile;
        return (
          profile !== null &&
          profile.countryCode === countryCode &&
          profile.status === "APPROVED" &&
          (profile.expiresAt === null || profile.expiresAt > now)
        );
      }),
  };
}

export function contributionPricingSnapshot(value: unknown): ContributionPricing | null {
  if (typeof value !== "object" || value === null) return null;
  const snapshot = value as Record<string, unknown>;
  const bigint = (key: string) =>
    typeof snapshot[key] === "string" && /^\d+$/.test(snapshot[key]) ? BigInt(snapshot[key]) : null;
  const feeAmount = bigint("feeAmount");
  const taxAmount = bigint("taxAmount");
  const commissionAmount = bigint("commissionAmount");
  const feeRevenueLedgerAccountId = snapshot.feeRevenueLedgerAccountId;
  const taxLedgerAccountId = snapshot.taxLedgerAccountId;
  const commissionLedgerAccountId = snapshot.commissionLedgerAccountId;
  if (
    feeAmount === null ||
    taxAmount === null ||
    commissionAmount === null ||
    typeof feeRevenueLedgerAccountId !== "string" ||
    (typeof taxLedgerAccountId !== "string" && taxLedgerAccountId !== null) ||
    (typeof commissionLedgerAccountId !== "string" && commissionLedgerAccountId !== null)
  )
    return null;
  return {
    feeAmount,
    taxAmount,
    commissionAmount,
    feeRevenueLedgerAccountId,
    taxLedgerAccountId,
    commissionLedgerAccountId,
  };
}

export interface CreateTontineDraftInput {
  name: string;
  description?: string;
  type: string;
  countryCode: string;
  currencyCode: string;
  contributionAmount: string;
  frequency: string;
  memberTargetCount: number;
  minMemberCount: number;
  maxMemberCount: number;
  startDate: string;
  contributionDueTime: string;
  gracePeriodMinutes: number;
  rotationMethod: string;
  termsVersion: string;
  environment: string;
  sharePolicy?: TontineSharePolicy | undefined;
  idempotencyKey?: string | undefined;
  deathPolicy?: TontineDeathPolicy | undefined;
  governancePolicy?: TontineGovernancePolicy | undefined;
}
export interface TontineSharePolicy {
  multipleIndividualPartsAllowed?: boolean;
  coOwnedPartsAllowed?: boolean;
  maxPartsPerMember?: number;
}
export interface TontineDeathPolicy {
  policy?: "FAMILY_PROTECTION" | "SUCCESSION_RESPONSIBILITY" | "GROUP_CONTINUITY";
  contributionAfterDeath?: "WAIVE" | "GROUP_SOLIDARITY" | "SUCCESSION_CONTINUES" | "REPLACEMENT";
  requireBeneficiary?: boolean;
}
export interface TontineGovernancePolicy {
  requireUnanimousAcceptance?: boolean;
  creatorMayProposeChanges?: boolean;
}
export interface InviteTontineMemberInput {
  recipientHandle: string;
  expiresAt: string;
}
export interface QuoteTontineContributionInput {
  sourceWalletId: string;
}
export interface InitiateTontineContributionInput {
  sourceWalletId: string;
  idempotencyKey: string;
}
export interface CreateReplacementProposalInput {
  candidateHandle: string;
  expiresAt: string;
}
export interface CreateTontineDisputeInput {
  type: string;
  subjectReference?: string;
  reason: string;
}
export interface CreateTontineParticipationShareInput {
  payoutMode: "INDIVIDUAL" | "SHARED";
  holderHandles: string[];
  allocationBps: number[];
  idempotencyKey?: string;
}
export type TontineMemberIncidentTransition =
  "REQUEST_EVIDENCE" | "BEGIN_REVIEW" | "APPROVE" | "REJECT" | "CLOSE";
export interface AttachTontineDisputeEvidenceInput {
  financialDocumentReference: string;
  description?: string;
}
export type TontineDisputeTransition =
  "TRIAGE" | "REQUEST_EVIDENCE" | "BEGIN_REVIEW" | "RESOLVE" | "ALLOW_APPEAL" | "FINALIZE";
export interface CreateRotationSwapProposalInput {
  firstMemberHandle: string;
  secondMemberHandle: string;
  expiresAt: string;
}

function creationPolicies(input: CreateTontineDraftInput) {
  const share = input.sharePolicy ?? {};
  const death = input.deathPolicy ?? {};
  const governance = input.governancePolicy ?? {};
  const maxPartsPerMember =
    share.maxPartsPerMember ?? (share.multipleIndividualPartsAllowed === true ? 3 : 1);
  if (!Number.isInteger(maxPartsPerMember) || maxPartsPerMember < 1 || maxPartsPerMember > 10)
    throw new BadRequestException("Tontine share rules are invalid");
  if (
    share.multipleIndividualPartsAllowed !== undefined &&
    typeof share.multipleIndividualPartsAllowed !== "boolean"
  )
    throw new BadRequestException("Tontine share rules are invalid");
  if (share.coOwnedPartsAllowed !== undefined && typeof share.coOwnedPartsAllowed !== "boolean")
    throw new BadRequestException("Tontine share rules are invalid");
  if (
    governance.requireUnanimousAcceptance !== undefined &&
    typeof governance.requireUnanimousAcceptance !== "boolean"
  )
    throw new BadRequestException("Tontine governance rules are invalid");
  if (
    governance.creatorMayProposeChanges !== undefined &&
    typeof governance.creatorMayProposeChanges !== "boolean"
  )
    throw new BadRequestException("Tontine governance rules are invalid");
  const policy = death.policy ?? "FAMILY_PROTECTION";
  const contributionAfterDeath = death.contributionAfterDeath ?? "WAIVE";
  if (!new Set(["FAMILY_PROTECTION", "SUCCESSION_RESPONSIBILITY", "GROUP_CONTINUITY"]).has(policy))
    throw new BadRequestException("Tontine death policy is invalid");
  if (
    !new Set(["WAIVE", "GROUP_SOLIDARITY", "SUCCESSION_CONTINUES", "REPLACEMENT"]).has(
      contributionAfterDeath,
    )
  )
    throw new BadRequestException("Tontine death policy is invalid");
  if (death.requireBeneficiary !== undefined && typeof death.requireBeneficiary !== "boolean")
    throw new BadRequestException("Tontine death policy is invalid");
  return {
    sharePolicy: {
      multipleIndividualPartsAllowed: share.multipleIndividualPartsAllowed === true,
      coOwnedPartsAllowed: share.coOwnedPartsAllowed === true,
      maxPartsPerMember,
    },
    deathPolicy: {
      policy,
      contributionAfterDeath,
      requireBeneficiary: death.requireBeneficiary !== false,
      settlement: "REQUIRES_REPORTED_INCIDENT_EVIDENCE_AND_COMPLIANCE_REVIEW",
    },
    governancePolicy: {
      requireUnanimousAcceptance: governance.requireUnanimousAcceptance !== false,
      creatorMayProposeChanges: governance.creatorMayProposeChanges !== false,
      memberApprovalRequiredForMaterialChanges: true,
    },
  };
}

@Injectable()
export class TontineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly ledger: LedgerService,
  ) {}
  private async withSerializableRetry<T>(
    operation: (database: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return withSerializationRetry(() =>
      this.prisma.$transaction(operation, { isolationLevel: "Serializable" }),
    );
  }
  async createDraft(input: CreateTontineDraftInput, userId: string) {
    if (
      input.name.trim().length < 2 ||
      input.name.trim().length > 120 ||
      !/^[1-9]\d*$/.test(input.contributionAmount) ||
      BigInt(input.contributionAmount) > 9_223_372_036_854_775_807n
    )
      throw new BadRequestException("Tontine name or contribution amount is invalid");
    if (
      !types.has(input.type) ||
      !frequencies.has(input.frequency) ||
      !rotations.has(input.rotationMethod)
    )
      throw new BadRequestException("Tontine rules are invalid");
    const { minMemberCount: min, memberTargetCount: target, maxMemberCount: max } = input;
    if (
      ![min, target, max].every(
        (value) => Number.isInteger(value) && value >= 2 && value <= 10_000,
      ) ||
      min > target ||
      target > max
    )
      throw new BadRequestException("Member counts are inconsistent");
    const startDate = new Date(input.startDate);
    if (Number.isNaN(startDate.getTime()))
      throw new BadRequestException("Tontine start date must be in the future");
    if (
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.contributionDueTime) ||
      !Number.isInteger(input.gracePeriodMinutes) ||
      input.gracePeriodMinutes < 0
    )
      throw new BadRequestException("Tontine due-time rules are invalid");
    const { termsVersion } = input;
    const policies = creationPolicies(input);
    const termsHash = createHash("sha256")
      .update(JSON.stringify({ termsVersion, policies }))
      .digest("hex");
    const key = input.idempotencyKey;
    if (key !== undefined && !/^[A-Za-z0-9_-]{8,150}$/.test(key))
      throw new BadRequestException("Tontine creation key is invalid");
    const publicReference =
      key === undefined
        ? `tnt_${randomUUID().replaceAll("-", "")}`
        : `tnt_${createHash("sha256")
            .update(JSON.stringify([userId, key]))
            .digest("hex")
            .slice(0, 40)}`;
    const creationFingerprint = createHash("sha256")
      .update(
        JSON.stringify({
          name: input.name.trim(),
          description: input.description?.trim() ?? null,
          type: input.type,
          countryCode: input.countryCode,
          currencyCode: input.currencyCode,
          contributionAmount: input.contributionAmount,
          frequency: input.frequency,
          min,
          target,
          max,
          startDate: startDate.toISOString(),
          contributionDueTime: input.contributionDueTime,
          gracePeriodMinutes: input.gracePeriodMinutes,
          rotationMethod: input.rotationMethod,
          termsVersion,
          environment: input.environment,
          policies,
        }),
      )
      .digest("hex");
    const operation = async (database: Prisma.TransactionClient) => {
      if (key !== undefined) {
        const existing = await database.tontine.findFirst({
          where: { publicReference, creatorUserId: userId },
          select: {
            publicReference: true,
            status: true,
            createdAt: true,
            auditEntries: {
              where: { action: "tontine.draft.created" },
              select: { details: true },
              take: 1,
            },
          },
        });
        if (existing !== null) {
          const details = existing.auditEntries[0]?.details;
          if (
            typeof details !== "object" ||
            details === null ||
            Array.isArray(details) ||
            details.creationFingerprint !== creationFingerprint
          )
            throw new ConflictException(
              "Tontine creation key was already used with different rules",
            );
          return {
            publicReference: existing.publicReference,
            status: existing.status,
            createdAt: existing.createdAt,
          };
        }
      }
      if (startDate <= new Date())
        throw new BadRequestException("Tontine start date must be in the future");
      return database.tontine.create({
        data: {
          publicReference,
          name: input.name.trim(),
          ...(input.description === undefined ? {} : { description: input.description.trim() }),
          type: input.type as never,
          creatorUserId: userId,
          countryCode: input.countryCode,
          currencyCode: input.currencyCode,
          contributionAmount: BigInt(input.contributionAmount),
          frequency: input.frequency as never,
          memberTargetCount: target,
          minMemberCount: min,
          maxMemberCount: max,
          startDate,
          rotationMethod: input.rotationMethod as never,
          sharePolicy: policies.sharePolicy,
          deathPolicy: policies.deathPolicy,
          governancePolicy: policies.governancePolicy,
          termsVersion,
          environment: input.environment,
          members: { create: { userId, role: "CREATOR", status: "PENDING_ACCEPTANCE" } },
          ruleVersions: {
            create: {
              version: 1,
              effectiveAt: new Date(),
              contributionAmount: BigInt(input.contributionAmount),
              frequencyRule: {
                frequency: input.frequency,
                contributionDueTime: input.contributionDueTime,
              },
              gracePeriodMinutes: input.gracePeriodMinutes,
              policySnapshot: policies,
              termsHash,
              createdByUserId: userId,
            },
          },
          auditEntries: {
            create: {
              actorUserId: userId,
              action: "tontine.draft.created",
              details: {
                termsVersion,
                policies,
                ...(key === undefined ? {} : { creationFingerprint }),
              },
            },
          },
        },
        select: { publicReference: true, status: true, createdAt: true },
      });
    };
    if (key === undefined) return this.prisma.$transaction(operation);
    try {
      return await this.withSerializableRetry(operation);
    } catch (error) {
      // A concurrent request may have claimed the same unique public reference.
      // Re-read its fingerprint instead of blindly inserting another draft.
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")
        return this.withSerializableRetry(operation);
      throw error;
    }
  }
  listMine(userId: string) {
    return this.prisma.tontine.findMany({
      where: { members: { some: { userId, status: { not: "REMOVED" } } } },
      orderBy: { updatedAt: "desc" },
      select: {
        publicReference: true,
        name: true,
        status: true,
        currencyCode: true,
        contributionAmount: true,
        frequency: true,
        members: { where: { userId }, select: { role: true, status: true } },
      },
    });
  }
  pendingInvitations(userId: string) {
    return this.prisma.tontineInvitation.findMany({
      where: { recipientUserId: userId, status: "PENDING", expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: {
        publicReference: true,
        expiresAt: true,
        createdAt: true,
        tontine: {
          select: {
            publicReference: true,
            name: true,
            countryCode: true,
            currencyCode: true,
            contributionAmount: true,
            frequency: true,
            startDate: true,
            rotationMethod: true,
            sharePolicy: true,
            deathPolicy: true,
            governancePolicy: true,
          },
        },
        invitedBy: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
      },
    });
  }
  async detail(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        members: { some: { userId, status: { not: "REMOVED" } } },
      },
      select: {
        publicReference: true,
        name: true,
        description: true,
        type: true,
        status: true,
        countryCode: true,
        currencyCode: true,
        contributionAmount: true,
        frequency: true,
        memberTargetCount: true,
        minMemberCount: true,
        startDate: true,
        visibility: true,
        rotationMethod: true,
        sharePolicy: true,
        deathPolicy: true,
        governancePolicy: true,
        members: {
          orderBy: { createdAt: "asc" },
          select: {
            status: true,
            role: true,
            rotationPosition: true,
            user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
          },
        },
      },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    return tontine;
  }
  async listParticipationShares(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        members: { some: { userId, status: { not: "REMOVED" } } },
      },
      select: { id: true },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine shares are unavailable");
    return this.prisma.tontineParticipationShare.findMany({
      where: { tontineId: tontine.id },
      orderBy: { shareNumber: "asc" },
      select: {
        publicReference: true,
        shareNumber: true,
        payoutMode: true,
        status: true,
        holders: {
          orderBy: { createdAt: "asc" },
          select: {
            allocationBps: true,
            acceptedAt: true,
            member: {
              select: {
                user: {
                  select: { profile: { select: { firstName: true, mansaIdentifier: true } } },
                },
              },
            },
          },
        },
      },
    });
  }
  async participationShareCalendarPreview(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        members: { some: { userId, status: { not: "REMOVED" } } },
      },
      select: {
        contributionAmount: true,
        currencyCode: true,
        participationShares: {
          where: { status: "ACTIVE" },
          orderBy: { shareNumber: "asc" },
          select: {
            publicReference: true,
            holders: { select: { allocationBps: true, memberId: true } },
          },
        },
      },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine share calendar is unavailable");
    const plan = calculateTontineShareCalendar(
      tontine.contributionAmount,
      tontine.participationShares,
    );
    return {
      currencyCode: tontine.currencyCode,
      shareCount: tontine.participationShares.length,
      grossAmountPerRound: plan.grossAmountPerRound,
      contributionByMember: plan.contributionByMember,
    };
  }
  async createParticipationShare(
    userId: string,
    tontineReference: string,
    input: CreateTontineParticipationShareInput,
  ) {
    if (!new Set<string>(["INDIVIDUAL", "SHARED"]).has(input.payoutMode))
      throw new BadRequestException("Tontine share mode is invalid");
    if (
      input.holderHandles.length !== input.allocationBps.length ||
      new Set(input.holderHandles).size !== input.holderHandles.length
    )
      throw new BadRequestException("Tontine share holders are invalid");
    if (
      input.holderHandles.some((handle) => handle.trim().length === 0) ||
      input.allocationBps.some(
        (allocation) => !Number.isInteger(allocation) || allocation <= 0 || allocation > 10_000,
      )
    )
      throw new BadRequestException("Tontine share allocations are invalid");
    if (input.allocationBps.reduce((total, allocation) => total + allocation, 0) !== 10_000)
      throw new BadRequestException("Tontine share allocation must equal 100 percent");
    if (
      (input.payoutMode === "INDIVIDUAL" &&
        (input.holderHandles.length !== 1 || input.allocationBps[0] !== 10_000)) ||
      (input.payoutMode === "SHARED" &&
        (input.holderHandles.length < 2 || input.holderHandles.length > 3))
    )
      throw new BadRequestException("Tontine share mode is invalid");
    const key = input.idempotencyKey;
    if (key !== undefined && !/^[A-Za-z0-9_-]{8,150}$/.test(key))
      throw new BadRequestException("Tontine share creation key is invalid");
    const reference =
      key === undefined
        ? `tns_${randomUUID().replaceAll("-", "")}`
        : `tns_${createHash("sha256")
            .update(JSON.stringify([userId, tontineReference, key]))
            .digest("hex")
            .slice(0, 40)}`;
    const fingerprint = createHash("sha256")
      .update(JSON.stringify([input.payoutMode, input.holderHandles, input.allocationBps]))
      .digest("hex");
    const operation = async (database: Prisma.TransactionClient) => {
      if (key !== undefined) {
        const existing = await database.tontineParticipationShare.findFirst({
          where: {
            publicReference: reference,
            tontine: { publicReference: tontineReference, creatorUserId: userId },
          },
          select: {
            publicReference: true,
            shareNumber: true,
            payoutMode: true,
            status: true,
            tontineId: true,
          },
        });
        if (existing !== null) {
          const audit = await database.tontineAudit.findFirst({
            where: {
              tontineId: existing.tontineId,
              actorUserId: userId,
              action: "tontine.participation_share.proposed",
              details: { path: ["shareReference"], equals: reference },
            },
            select: { details: true },
          });
          const details = audit?.details;
          if (
            typeof details !== "object" ||
            details === null ||
            Array.isArray(details) ||
            details.creationFingerprint !== fingerprint
          )
            throw new ConflictException(
              "Tontine share creation key was already used with different allocations",
            );
          return {
            publicReference: existing.publicReference,
            shareNumber: existing.shareNumber,
            payoutMode: existing.payoutMode,
            status: existing.status,
          };
        }
      }
      const tontine = await database.tontine.findFirst({
        where: {
          publicReference: tontineReference,
          creatorUserId: userId,
          status: { in: ["DRAFT", "PENDING_CONFIGURATION", "PENDING_MEMBERS"] },
        },
        select: { id: true, sharePolicy: true, contributionAmount: true },
      });
      if (tontine === null)
        throw new UnauthorizedException("Tontine share configuration is unavailable");
      const policy = tontine.sharePolicy as TontineSharePolicy | null;
      if (input.payoutMode === "SHARED" && policy?.coOwnedPartsAllowed !== true)
        throw new ConflictException("Shared tontine parts are not enabled");
      const members = await database.tontineMember.findMany({
        where: {
          tontineId: tontine.id,
          status: {
            in: ["INVITED", "PENDING_ACCEPTANCE", "PENDING_KYC", "PENDING_APPROVAL", "ACTIVE"],
          },
          user: { profile: { mansaIdentifier: { in: input.holderHandles } } },
        },
        select: { id: true, user: { select: { profile: { select: { mansaIdentifier: true } } } } },
      });
      if (members.length !== input.holderHandles.length)
        throw new BadRequestException("Every share holder must be an invited tontine member");
      const maxParts = policy?.maxPartsPerMember ?? 1;
      if (!Number.isInteger(maxParts) || maxParts < 1 || maxParts > 10)
        throw new ConflictException("Tontine share policy is invalid");
      const holderMemberIds = members.map((member) => member.id);
      const existing = await database.tontineParticipationShareHolder.groupBy({
        by: ["memberId"],
        where: {
          memberId: { in: holderMemberIds },
          share: { tontineId: tontine.id, status: { not: "CANCELLED" } },
        },
        _count: { memberId: true },
      });
      if (
        input.payoutMode === "INDIVIDUAL" &&
        policy?.multipleIndividualPartsAllowed !== true &&
        existing.some((entry) => entry._count.memberId > 0)
      )
        throw new ConflictException("Multiple tontine parts are not enabled");
      if (existing.some((entry) => entry._count.memberId >= maxParts))
        throw new ConflictException("A share holder has reached the permitted number of parts");
      const shareNumber =
        (
          await database.tontineParticipationShare.aggregate({
            where: { tontineId: tontine.id },
            _max: { shareNumber: true },
          })
        )._max.shareNumber ?? 0;
      const byHandle = new Map(
        members.map((member) => [member.user.profile?.mansaIdentifier, member]),
      );
      calculateTontineShareCalendar(tontine.contributionAmount, [
        {
          publicReference: "pending",
          holders: input.holderHandles.map((handle, index) => ({
            memberId: byHandle.get(handle)?.id ?? "",
            allocationBps: input.allocationBps[index] ?? 0,
          })),
        },
      ]);
      const share = await database.tontineParticipationShare.create({
        data: {
          publicReference: reference,
          tontineId: tontine.id,
          shareNumber: shareNumber + 1,
          payoutMode: input.payoutMode,
          createdByUserId: userId,
          holders: {
            create: input.holderHandles.map((handle, index) => ({
              memberId: byHandle.get(handle)?.id ?? "",
              allocationBps: input.allocationBps[index] ?? 0,
            })),
          },
        },
        select: { publicReference: true, shareNumber: true, payoutMode: true, status: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.participation_share.proposed",
          details: {
            shareReference: share.publicReference,
            payoutMode: share.payoutMode,
            holders: input.holderHandles,
            allocationBps: input.allocationBps,
            ...(key === undefined ? {} : { creationFingerprint: fingerprint }),
          },
        },
      });
      return share;
    };
    try {
      return await this.withSerializableRetry(operation);
    } catch (error) {
      if (
        key !== undefined &&
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      )
        return this.withSerializableRetry(operation);
      throw error;
    }
  }
  async acceptParticipationShare(userId: string, tontineReference: string, shareReference: string) {
    return this.withSerializableRetry(async (database) => {
      const holder = await database.tontineParticipationShareHolder.findFirst({
        where: {
          share: {
            publicReference: shareReference,
            tontine: { publicReference: tontineReference },
          },
          member: { userId, status: { in: ["PENDING_KYC", "PENDING_APPROVAL", "ACTIVE"] } },
        },
        select: {
          id: true,
          shareId: true,
          acceptedAt: true,
          member: { select: { termsVersionAccepted: true, termsAcceptedAt: true } },
          share: {
            select: {
              id: true,
              tontineId: true,
              status: true,
              tontine: { select: { status: true, termsVersion: true } },
            },
          },
        },
      });
      if (holder === null)
        throw new UnauthorizedException("Tontine share acceptance is unavailable");
      if (
        holder.member.termsAcceptedAt === null ||
        holder.member.termsVersionAccepted !== holder.share.tontine.termsVersion
      )
        throw new ConflictException(
          "Current tontine terms must be accepted before accepting a share",
        );
      if (holder.share.status === "ACTIVE" && holder.acceptedAt !== null)
        return { publicReference: shareReference, status: "ACTIVE", accepted: true };
      if (holder.share.status !== "PENDING_ACCEPTANCE")
        throw new ConflictException("Tontine share is no longer awaiting acceptance");
      if (
        !["DRAFT", "PENDING_CONFIGURATION", "PENDING_MEMBERS", "READY_TO_START"].includes(
          holder.share.tontine.status,
        )
      )
        throw new ConflictException("Tontine share consent is frozen after activation");
      if (holder.acceptedAt === null) {
        const accepted = await database.tontineParticipationShareHolder.updateMany({
          where: { id: holder.id, acceptedAt: null },
          data: { acceptedAt: new Date() },
        });
        if (accepted.count !== 1)
          throw new ConflictException("Tontine share consent was already recorded");
      }
      const pending = await database.tontineParticipationShareHolder.count({
        where: { shareId: holder.shareId, acceptedAt: null },
      });
      const status = pending === 0 ? "ACTIVE" : "PENDING_ACCEPTANCE";
      if (pending === 0) {
        const activated = await database.tontineParticipationShare.updateMany({
          where: { id: holder.share.id, status: "PENDING_ACCEPTANCE" },
          data: { status: "ACTIVE" },
        });
        if (activated.count !== 1)
          throw new ConflictException("Tontine share activation was already claimed");
      }
      if (holder.acceptedAt === null || pending === 0)
        await database.tontineAudit.create({
          data: {
            tontineId: holder.share.tontineId,
            actorUserId: userId,
            action:
              holder.acceptedAt === null
                ? "tontine.participation_share.accepted"
                : "tontine.participation_share.activated",
            details: { shareReference, activated: pending === 0 },
          },
        });
      return { publicReference: shareReference, status, accepted: true };
    });
  }
  async startReadiness(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: { publicReference: tontineReference, creatorUserId: userId },
      select: {
        id: true,
        publicReference: true,
        status: true,
        countryCode: true,
        currencyCode: true,
        environment: true,
        contributionAmount: true,
        minMemberCount: true,
        memberTargetCount: true,
        startDate: true,
        rotationMethod: true,
        termsVersion: true,
        members: {
          select: {
            id: true,
            status: true,
            termsVersionAccepted: true,
            termsAcceptedAt: true,
            user: { select: { kycProfile: { select: activationKycSelect } } },
          },
        },
        participationShares: {
          where: { status: { not: "CANCELLED" } },
          select: {
            publicReference: true,
            status: true,
            holders: { select: { memberId: true, allocationBps: true, acceptedAt: true } },
          },
        },
      },
    });
    if (tontine === null)
      throw new UnauthorizedException("Tontine activation readiness is unavailable");
    const activeMemberCount = tontine.members.filter((member) => member.status === "ACTIVE").length;
    const eligibility = activationEligibility(
      tontine.members.filter((member) => member.status === "ACTIVE"),
      tontine.termsVersion,
      tontine.countryCode,
      new Date(),
    );
    let pricing: {
      available: boolean;
      feeAmount: bigint | null;
      taxAmount: bigint | null;
      totalPerContribution: bigint | null;
      paymentMethod: "MANSA_INTERNAL_TRANSFER";
    };
    try {
      const resolved = await this.resolveContributionPricing(
        tontine.contributionAmount,
        tontine.currencyCode,
        tontine.countryCode,
        tontine.environment,
      );
      pricing = {
        available: true,
        feeAmount: resolved.feeAmount,
        taxAmount: resolved.taxAmount,
        totalPerContribution: tontine.contributionAmount + resolved.feeAmount + resolved.taxAmount,
        paymentMethod: "MANSA_INTERNAL_TRANSFER",
      };
    } catch {
      pricing = {
        available: false,
        feeAmount: null,
        taxAmount: null,
        totalPerContribution: null,
        paymentMethod: "MANSA_INTERNAL_TRANSFER",
      };
    }
    let participationShareSchedulingReady = tontine.participationShares.length === 0;
    if (!participationShareSchedulingReady) {
      try {
        const plan = calculateTontineShareCalendar(
          tontine.contributionAmount,
          tontine.participationShares,
        );
        const activeMembers = tontine.members.filter((member) => member.status === "ACTIVE");
        participationShareSchedulingReady =
          tontine.participationShares.every(
            (share) =>
              share.status === "ACTIVE" &&
              share.holders.every(
                (holder) =>
                  holder.acceptedAt !== null &&
                  activeMembers.some((member) => member.id === holder.memberId),
              ),
          ) &&
          activeMembers.every((member) =>
            plan.contributionByMember.some((contribution) => contribution.memberId === member.id),
          );
      } catch {
        participationShareSchedulingReady = false;
      }
    }
    let rotationWorkflowReady =
      tontine.rotationMethod === "FIXED_ORDER" ||
      tontine.rotationMethod === "RANDOMIZED_BEFORE_START";
    if (
      tontine.rotationMethod === "MEMBER_VOTE_BEFORE_START" ||
      tontine.rotationMethod === "ADMIN_PROPOSED_MEMBER_APPROVED"
    ) {
      const decision = await this.prisma.tontineDecision.findFirst({
        where: {
          tontineId: tontine.id,
          type:
            tontine.participationShares.length === 0
              ? "INITIAL_ROTATION"
              : "INITIAL_SHARE_ROTATION",
          status: "EXECUTED",
        },
        orderBy: { approvedAt: "desc" },
        select: { payload: true },
      });
      const payload = decision?.payload;
      const references =
        typeof payload === "object" && payload !== null && "shareReferences" in payload
          ? payload.shareReferences
          : null;
      const memberOrder = decision === null ? null : initialRotationPayload(decision.payload);
      const activeMembers = tontine.members.filter((member) => member.status === "ACTIVE");
      rotationWorkflowReady =
        tontine.participationShares.length > 0
          ? Array.isArray(references) &&
            references.length === tontine.participationShares.length &&
            new Set(references).size === references.length &&
            tontine.participationShares.every((share) => references.includes(share.publicReference))
          : memberOrder !== null &&
            memberOrder.memberIds.length === activeMembers.length &&
            new Set(memberOrder.memberIds).size === activeMembers.length &&
            activeMembers.every((member) => memberOrder.memberIds.includes(member.id));
    }
    return {
      tontineReference: tontine.publicReference,
      status: tontine.status,
      currencyCode: tontine.currencyCode,
      contributionAmount: tontine.contributionAmount,
      activeMemberCount,
      minMemberCount: tontine.minMemberCount,
      memberTargetCount: tontine.memberTargetCount,
      estimatedRoundCount: tontine.participationShares.length || activeMemberCount,
      expectedGrossAmountPerRound:
        tontine.contributionAmount *
        BigInt(tontine.participationShares.length || activeMemberCount),
      startDate: tontine.startDate,
      rotationMethod: tontine.rotationMethod,
      participationShares: {
        configuredCount: tontine.participationShares.length,
        activeCount: tontine.participationShares.filter((share) => share.status === "ACTIVE")
          .length,
      },
      pricing,
      requirements: {
        ...eligibility,
        permittedStatus: tontine.status === "DRAFT" || tontine.status === "READY_TO_START",
        minimumActiveMembersReached: activeMemberCount >= tontine.minMemberCount,
        startDateConfigured: tontine.startDate !== null,
        rotationWorkflowReady,
        participationShareSchedulingReady,
        pricingAvailable: pricing.available,
      },
      executable: false,
    };
  }
  async rounds(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        members: { some: { userId, status: { not: "REMOVED" } } },
      },
      select: { id: true },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    const rounds = await this.prisma.tontineRound.findMany({
      where: { tontineId: tontine.id },
      orderBy: { roundNumber: "asc" },
      select: {
        roundNumber: true,
        opensAt: true,
        dueAt: true,
        graceEndsAt: true,
        expectedGrossAmount: true,
        confirmedGrossAmount: true,
        payoutStatus: true,
        beneficiaryAllocationSnapshot: true,
        contributions: { select: { status: true } },
        beneficiaryMember: {
          select: {
            user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
          },
        },
        beneficiaryParticipationShare: {
          select: {
            publicReference: true,
            payoutMode: true,
            holders: {
              orderBy: { createdAt: "asc" },
              select: {
                allocationBps: true,
                member: {
                  select: {
                    user: {
                      select: { profile: { select: { firstName: true, mansaIdentifier: true } } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    const now = new Date();
    return rounds.map(({ contributions, ...round }) => ({
      ...round,
      dueDateChangeEligible:
        round.opensAt > now &&
        round.payoutStatus === "NOT_READY" &&
        contributions.every((contribution) => contribution.status === "EXPECTED"),
      swapEligible:
        round.opensAt > now &&
        round.payoutStatus === "NOT_READY" &&
        round.beneficiaryParticipationShare !== null &&
        round.beneficiaryAllocationSnapshot !== null &&
        contributions.every((contribution) => contribution.status === "EXPECTED"),
    }));
  }
  async payoutReadiness(userId: string, tontineReference: string, roundNumber: number) {
    if (!Number.isInteger(roundNumber) || roundNumber < 1)
      throw new BadRequestException("Round number is invalid");
    return this.withSerializableRetry(async (database) => {
      const round = await database.tontineRound.findFirst({
        where: {
          roundNumber,
          tontine: {
            publicReference: tontineReference,
            members: { some: { userId, status: { not: "REMOVED" } } },
          },
        },
        select: {
          dueAt: true,
          expectedGrossAmount: true,
          confirmedGrossAmount: true,
          payoutStatus: true,
          contributions: { select: contributionEvidenceSelect },
          tontine: { select: collectionContextSelect },
          ...beneficiaryRoundSelect,
        },
      });
      if (round === null) throw new UnauthorizedException("Round is unavailable");
      const now = new Date();
      const confirmedContributionCount = round.contributions.filter(
        (contribution) => contribution.status === "CONFIRMED",
      ).length;
      const collection = await this.collectionEvidenceWithClient(database, round, now);
      const ledgerEvidenceComplete = collection.ledgerEvidenceComplete;
      const beneficiaries = assessTontineBeneficiaries(round, now);
      const beneficiaryKycEligible = beneficiaries.kycEligible;
      return {
        payoutStatus: round.payoutStatus,
        requirements: {
          dueDateReached: round.dueAt <= now,
          allContributionsConfirmed:
            confirmedContributionCount === round.contributions.length &&
            round.contributions.length > 0,
          confirmedContributionCount,
          expectedContributionCount: round.contributions.length,
          ledgerEvidenceComplete,
          aggregateMatchesLedger: collection.aggregateMatchesLedger,
          collectedGrossAmount: collection.collectedGrossAmount,
          groupAllowsDistributionReview: ["ACTIVE", "PAUSED"].includes(round.tontine.status),
          expectedGrossAmount: round.expectedGrossAmount,
          confirmedGrossAmount: round.confirmedGrossAmount,
          beneficiaryKycEligible,
          beneficiaryAllocationValid: beneficiaries.allocationValid,
          complianceFraudApproved: false,
          complianceReviewQueued: round.payoutStatus === "PENDING_REVIEW",
          financialRailConfirmed: false,
        },
        executable: false,
      };
    });
  }
  private async collectionEvidenceWithClient(
    database: Prisma.TransactionClient,
    round: {
      contributions: Prisma.TontineContributionGetPayload<{
        select: typeof contributionEvidenceSelect;
      }>[];
      expectedGrossAmount: bigint;
      confirmedGrossAmount: bigint;
      tontine: Prisma.TontineGetPayload<{ select: typeof collectionContextSelect }>;
    },
    now: Date,
  ) {
    const ids = round.contributions.flatMap((item) =>
      item.status === "CONFIRMED" && item.ledgerTransactionId !== null
        ? [item.ledgerTransactionId]
        : [],
    );
    const postings =
      ids.length === 0
        ? []
        : await database.ledgerTransaction.findMany({
            where: { id: { in: ids } },
            select: {
              id: true,
              status: true,
              type: true,
              businessReference: true,
              currencyCode: true,
              countryCode: true,
              environment: true,
              entries: {
                select: {
                  accountId: true,
                  direction: true,
                  amount: true,
                  status: true,
                  currencyCode: true,
                },
              },
            },
          });
    const evidence = assessReplacementContributions(
      round.contributions,
      postings,
      round.tontine,
      now,
    );
    const collectedGrossAmount = round.contributions
      .filter((item) => item.status === "CONFIRMED")
      .reduce((total, item) => total + item.amountBase, 0n);
    return {
      ledgerEvidenceComplete:
        evidence.allContributionsConfirmed && evidence.contributionsLedgerVerified,
      aggregateMatchesLedger:
        evidence.allContributionsConfirmed &&
        evidence.contributionsLedgerVerified &&
        round.expectedGrossAmount > 0n &&
        collectedGrossAmount === round.expectedGrossAmount &&
        collectedGrossAmount === round.confirmedGrossAmount,
      collectedGrossAmount,
    };
  }
  async requestPayoutReview(userId: string, tontineReference: string, roundNumber: number) {
    if (!Number.isInteger(roundNumber) || roundNumber < 1)
      throw new BadRequestException("Round number is invalid");
    return this.withSerializableRetry(async (database) => {
      const round = await database.tontineRound.findFirst({
        where: {
          roundNumber,
          tontine: { publicReference: tontineReference, creatorUserId: userId },
        },
        select: {
          id: true,
          payoutStatus: true,
          dueAt: true,
          expectedGrossAmount: true,
          confirmedGrossAmount: true,
          contributions: { select: contributionEvidenceSelect },
          ...beneficiaryRoundSelect,
          tontine: { select: collectionContextSelect },
        },
      });
      if (round === null) throw new UnauthorizedException("Payout review is unavailable");
      if (round.payoutStatus === "PENDING_REVIEW")
        return { roundNumber, payoutStatus: "PENDING_REVIEW", executable: false };
      if (round.payoutStatus !== "NOT_READY")
        throw new ConflictException("Payout review is not available from its current state");
      const now = new Date();
      const beneficiaries = assessTontineBeneficiaries(round, now);
      const allContributionsConfirmed =
        round.contributions.length > 0 &&
        round.contributions.every((contribution) => contribution.status === "CONFIRMED");
      const collection = await this.collectionEvidenceWithClient(database, round, now);
      const ledgerEvidenceComplete = collection.ledgerEvidenceComplete;
      const beneficiaryKycEligible = beneficiaries.kycEligible;
      if (
        round.dueAt > now ||
        !allContributionsConfirmed ||
        !ledgerEvidenceComplete ||
        !collection.aggregateMatchesLedger ||
        !beneficiaryKycEligible ||
        !["ACTIVE", "PAUSED"].includes(round.tontine.status)
      )
        throw new ConflictException("Payout preconditions are not satisfied");
      const claimed = await database.tontineRound.updateMany({
        where: { id: round.id, payoutStatus: "NOT_READY" },
        data: { payoutStatus: "PENDING_REVIEW" },
      });
      if (claimed.count !== 1) throw new ConflictException("Payout review was already claimed");
      await database.tontineAudit.create({
        data: {
          tontineId: round.tontine.id,
          actorUserId: userId,
          action: "tontine.payout.review_requested",
          details: { tontineReference: round.tontine.publicReference, roundNumber },
        },
      });
      await Promise.all(
        [...new Set([userId, ...beneficiaries.recipientUserIds])].map((recipientUserId) =>
          this.notifications.createWithClient(
            database,
            {
              recipientUserId,
              type: "tontine.payout.review-requested",
              category: "COMPLIANCE",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Distribution en revue",
              body: "Les préconditions de collecte sont satisfaites. La distribution reste bloquée jusqu’aux contrôles conformité, fraude et rail financier.",
              locale: "fr-FR",
              countryCode: round.tontine.countryCode,
              environment: round.tontine.environment,
              idempotencyKey: `tontine-payout-review-${round.tontine.publicReference}-${String(roundNumber)}-${recipientUserId}`,
              source: "tontine-service",
              businessReference: round.tontine.publicReference,
            },
            userId,
          ),
        ),
      );
      return { roundNumber, payoutStatus: "PENDING_REVIEW", executable: false };
    });
  }
  async reconcileRound(userId: string, tontineReference: string, roundNumber: number) {
    if (!Number.isInteger(roundNumber) || roundNumber < 1)
      throw new BadRequestException("Round number is invalid");
    const round = await this.prisma.tontineRound.findFirst({
      where: { roundNumber, tontine: { publicReference: tontineReference, creatorUserId: userId } },
      select: {
        expectedGrossAmount: true,
        confirmedGrossAmount: true,
        payoutStatus: true,
        contributions: { select: { amountBase: true, status: true, ledgerTransactionId: true } },
      },
    });
    if (round === null) throw new UnauthorizedException("Round reconciliation is unavailable");
    const confirmed = round.contributions.filter(
      (contribution) => contribution.status === "CONFIRMED",
    );
    const confirmedContributionAmount = confirmed.reduce(
      (total, contribution) => total + contribution.amountBase,
      0n,
    );
    const ledgerPostingCount = confirmed.filter(
      (contribution) => contribution.ledgerTransactionId !== null,
    ).length;
    const aggregateMatchesConfirmedContributions =
      round.confirmedGrossAmount === confirmedContributionAmount;
    const expectedAmountCollected = confirmedContributionAmount === round.expectedGrossAmount;
    const ledgerEvidenceComplete = ledgerPostingCount === confirmed.length;
    return {
      roundNumber,
      payoutStatus: round.payoutStatus,
      expectedGrossAmount: round.expectedGrossAmount,
      confirmedGrossAmount: round.confirmedGrossAmount,
      confirmedContributionAmount,
      confirmedContributionCount: confirmed.length,
      ledgerPostingCount,
      aggregateMatchesConfirmedContributions,
      expectedAmountCollected,
      ledgerEvidenceComplete,
      reconciled: aggregateMatchesConfirmedContributions && ledgerEvidenceComplete,
      distributionExecuted: false,
    };
  }
  async contributionSchedule(userId: string, tontineReference: string) {
    const member = await this.prisma.tontineMember.findFirst({
      where: { userId, tontine: { publicReference: tontineReference } },
      select: { id: true },
    });
    if (member === null) throw new UnauthorizedException("Tontine membership is unavailable");
    return this.prisma.tontineContribution.findMany({
      where: { memberId: member.id },
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
      select: {
        publicReference: true,
        amountBase: true,
        feeAmount: true,
        taxAmount: true,
        amountDue: true,
        status: true,
        dueAt: true,
        confirmedAt: true,
        sourceWalletId: true,
        round: { select: { roundNumber: true, opensAt: true, payoutStatus: true } },
      },
    });
  }
  async dashboard(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        members: { some: { userId, status: { not: "REMOVED" } } },
      },
      select: {
        id: true,
        publicReference: true,
        name: true,
        status: true,
        currencyCode: true,
        contributionAmount: true,
        members: { select: { status: true } },
        _count: { select: { rounds: true } },
      },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    const now = new Date();
    const [expected, confirmed, overdue, nextContribution] = await Promise.all([
      this.prisma.tontineContribution.count({
        where: { tontineId: tontine.id, status: "EXPECTED" },
      }),
      this.prisma.tontineContribution.count({
        where: { tontineId: tontine.id, status: "CONFIRMED" },
      }),
      this.prisma.tontineContribution.count({
        where: {
          tontineId: tontine.id,
          dueAt: { lt: now },
          status: {
            in: ["EXPECTED", "INITIATED", "PENDING_PAYMENT", "AUTHORIZED", "GRACE_PERIOD"],
          },
        },
      }),
      this.prisma.tontineContribution.findFirst({
        where: {
          tontineId: tontine.id,
          member: { userId },
          status: {
            in: ["EXPECTED", "INITIATED", "PENDING_PAYMENT", "AUTHORIZED", "GRACE_PERIOD"],
          },
        },
        orderBy: { dueAt: "asc" },
        select: {
          publicReference: true,
          amountDue: true,
          status: true,
          dueAt: true,
          round: { select: { roundNumber: true } },
        },
      }),
    ]);
    return {
      publicReference: tontine.publicReference,
      name: tontine.name,
      status: tontine.status,
      currencyCode: tontine.currencyCode,
      contributionAmount: tontine.contributionAmount,
      activeMemberCount: tontine.members.filter((member) => member.status === "ACTIVE").length,
      totalMemberCount: tontine.members.length,
      roundCount: tontine._count.rounds,
      contributionSummary: { expected, confirmed, overdue },
      nextContribution,
    };
  }
  async metrics(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: { publicReference: tontineReference, creatorUserId: userId },
      select: { id: true, currencyCode: true },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine metrics are unavailable");
    const [members, contributions, rounds, disputes] = await Promise.all([
      this.prisma.tontineMember.groupBy({
        by: ["status"],
        where: { tontineId: tontine.id },
        _count: { _all: true },
      }),
      this.prisma.tontineContribution.groupBy({
        by: ["status"],
        where: { tontineId: tontine.id },
        _count: { _all: true },
        _sum: { amountBase: true, feeAmount: true, taxAmount: true },
      }),
      this.prisma.tontineRound.groupBy({
        by: ["payoutStatus"],
        where: { tontineId: tontine.id },
        _count: { _all: true },
      }),
      this.prisma.tontineDispute.groupBy({
        by: ["status"],
        where: { tontineId: tontine.id },
        _count: { _all: true },
      }),
    ]);
    const contributionStatus = Object.fromEntries(
      contributions.map((item) => [
        item.status,
        {
          count: item._count._all,
          amountBase: item._sum.amountBase ?? 0n,
          feeAmount: item._sum.feeAmount ?? 0n,
          taxAmount: item._sum.taxAmount ?? 0n,
        },
      ]),
    );
    const membershipStatus = Object.fromEntries(
      members.map((item) => [item.status, item._count._all]),
    );
    const payoutStatus = Object.fromEntries(
      rounds.map((item) => [item.payoutStatus, item._count._all]),
    );
    const disputeStatus = Object.fromEntries(
      disputes.map((item) => [item.status, item._count._all]),
    );
    return {
      currencyCode: tontine.currencyCode,
      membership: membershipStatus,
      contributions: contributionStatus,
      payouts: payoutStatus,
      disputes: disputeStatus,
      confirmedVolume: contributionStatus.CONFIRMED?.amountBase ?? 0n,
      feeVolume: contributionStatus.CONFIRMED?.feeAmount ?? 0n,
      taxVolume: contributionStatus.CONFIRMED?.taxAmount ?? 0n,
      lateContributionCount: contributionStatus.LATE?.count ?? 0,
      paymentFailureCount: contributionStatus.FAILED?.count ?? 0,
    };
  }
  async lateMembers(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: { publicReference: tontineReference, creatorUserId: userId },
      select: { id: true },
    });
    if (tontine === null)
      throw new UnauthorizedException("Tontine late-member controls are unavailable");
    const members = await this.prisma.tontineMember.findMany({
      where: { tontineId: tontine.id, contributions: { some: { status: "LATE" } } },
      orderBy: [{ rotationPosition: "asc" }, { createdAt: "asc" }],
      select: {
        status: true,
        rotationPosition: true,
        user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
        contributions: {
          where: { status: "LATE" },
          orderBy: { dueAt: "asc" },
          select: {
            publicReference: true,
            amountDue: true,
            dueAt: true,
            status: true,
            round: { select: { roundNumber: true } },
          },
        },
      },
    });
    return members.map((member) => ({
      member: member.user.profile,
      membershipStatus: member.status,
      rotationPosition: member.rotationPosition,
      lateContributionCount: member.contributions.length,
      oldestLateContribution: member.contributions[0] ?? null,
      lateContributions: member.contributions,
      requiresManualPolicyReview: true,
      automaticPenaltyApplied: false,
    }));
  }
  async memberRoster(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        members: { some: { userId, status: { not: "REMOVED" } } },
      },
      select: { id: true, creatorUserId: true },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine member roster is unavailable");
    const members = await this.prisma.tontineMember.findMany({
      where: { tontineId: tontine.id },
      orderBy: [{ rotationPosition: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        status: true,
        role: true,
        rotationPosition: true,
        joinedAt: true,
        receivedTurnAt: true,
        exitAt: true,
        user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
        contributions: {
          where: {
            status: {
              in: [
                "EXPECTED",
                "INITIATED",
                "PENDING_PAYMENT",
                "AUTHORIZED",
                "GRACE_PERIOD",
                "LATE",
              ],
            },
          },
          orderBy: { dueAt: "asc" },
          take: 1,
          select: {
            publicReference: true,
            dueAt: true,
            status: true,
            round: { select: { roundNumber: true } },
          },
        },
        exitRequests: { where: { status: "PENDING" }, select: { publicReference: true } },
      },
    });
    const canSeePendingExit = tontine.creatorUserId === userId;
    return members.map((member) => ({
      profile: member.user.profile,
      membershipStatus: member.status,
      role: member.role,
      rotationPosition: member.rotationPosition,
      joinedAt: member.joinedAt,
      receivedTurnAt: member.receivedTurnAt,
      exitAt: member.exitAt,
      nextContribution: member.contributions[0] ?? null,
      ...(canSeePendingExit
        ? { pendingExitRequestReference: member.exitRequests[0]?.publicReference ?? null }
        : {}),
    }));
  }
  async audit(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: { publicReference: tontineReference, creatorUserId: userId },
      select: { id: true },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine audit is unavailable");
    return this.prisma.tontineAudit.findMany({
      where: { tontineId: tontine.id },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { action: true, reason: true, details: true, createdAt: true, actorUserId: true },
    });
  }
  async requestExit(userId: string, tontineReference: string, reason: string) {
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 3 || normalizedReason.length > 500)
      throw new BadRequestException("Exit reason must contain between 3 and 500 characters");
    return this.withSerializableRetry(async (database) => {
      const member = await database.tontineMember.findFirst({
        where: {
          userId,
          status: "ACTIVE",
          tontine: { publicReference: tontineReference, status: { in: ["ACTIVE", "PAUSED"] } },
        },
        select: {
          id: true,
          receivedTurnAt: true,
          contributions: { select: { amountDue: true, status: true, dueAt: true } },
          tontine: {
            select: { id: true, creatorUserId: true, countryCode: true, environment: true },
          },
        },
      });
      if (member === null) throw new ConflictException("Active tontine membership is required");
      const existing = await database.tontineExitRequest.findFirst({
        where: { memberId: member.id, status: "PENDING" },
        select: {
          publicReference: true,
          status: true,
          assessmentSnapshot: true,
          requestedAt: true,
        },
      });
      if (existing !== null) return existing;
      const now = new Date();
      const unsettled = member.contributions.filter(
        (contribution) => contribution.status !== "CONFIRMED",
      );
      const assessmentSnapshot = {
        classification:
          member.receivedTurnAt === null ? "BEFORE_FIRST_BENEFIT" : "AFTER_RECEIVED_TURN",
        receivedTurnAt: member.receivedTurnAt?.toISOString() ?? null,
        confirmedContributionCount: member.contributions.filter(
          (contribution) => contribution.status === "CONFIRMED",
        ).length,
        unsettledContributionCount: unsettled.length,
        unsettledContributionAmount: unsettled
          .reduce((total, contribution) => total + contribution.amountDue, 0n)
          .toString(),
        futureContributionCount: unsettled.filter((contribution) => contribution.dueAt > now)
          .length,
        requiresReplacementReview: unsettled.some((contribution) => contribution.dueAt > now),
        capturedAt: now.toISOString(),
      };
      const request = await database.tontineExitRequest.create({
        data: {
          publicReference: `tnx_${randomUUID().replaceAll("-", "")}`,
          tontineId: member.tontine.id,
          memberId: member.id,
          reason: normalizedReason,
          assessmentSnapshot,
        },
        select: {
          publicReference: true,
          status: true,
          assessmentSnapshot: true,
          requestedAt: true,
        },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: member.tontine.id,
          actorUserId: userId,
          action: "tontine.member.exit_requested",
          details: { exitRequestReference: request.publicReference, assessmentSnapshot },
        },
      });
      await this.notifications.createWithClient(
        database,
        {
          recipientUserId: member.tontine.creatorUserId,
          type: "tontine.member.exit-requested",
          category: "INFORMATION",
          priority: "HIGH",
          sensitivity: "PRIVATE",
          title: "Demande de sortie Tontine",
          body: "Un membre a demandé une sortie ; les obligations restent en vigueur jusqu’à décision conforme.",
          locale: "fr-FR",
          countryCode: member.tontine.countryCode,
          environment: member.tontine.environment,
          idempotencyKey: `tontine-exit-${request.publicReference}`,
          source: "tontine-service",
          businessReference: request.publicReference,
        },
        userId,
      );
      return request;
    });
  }
  async listExitRequests(userId: string, tontineReference: string) {
    const membership = await this.prisma.tontineMember.findFirst({
      where: { userId, tontine: { publicReference: tontineReference } },
      select: { id: true, tontine: { select: { id: true, creatorUserId: true } } },
    });
    if (membership === null) throw new UnauthorizedException("Tontine membership is unavailable");
    return this.prisma.tontineExitRequest.findMany({
      where: {
        tontineId: membership.tontine.id,
        ...(membership.tontine.creatorUserId === userId ? {} : { memberId: membership.id }),
      },
      orderBy: { requestedAt: "desc" },
      select: {
        publicReference: true,
        status: true,
        reason: true,
        assessmentSnapshot: true,
        requestedAt: true,
        resolvedAt: true,
        member: {
          select: {
            user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
          },
        },
      },
    });
  }
  async cancelExitRequest(userId: string, tontineReference: string, exitRequestReference: string) {
    return this.withSerializableRetry(async (database) => {
      const exitRequest = await database.tontineExitRequest.findFirst({
        where: {
          publicReference: exitRequestReference,
          member: { userId, tontine: { publicReference: tontineReference } },
        },
        select: {
          id: true,
          publicReference: true,
          status: true,
          resolvedAt: true,
          tontine: {
            select: { id: true, creatorUserId: true, countryCode: true, environment: true },
          },
        },
      });
      if (exitRequest === null) throw new UnauthorizedException("Exit request is unavailable");
      if (exitRequest.status === "CANCELLED")
        return {
          publicReference: exitRequest.publicReference,
          status: exitRequest.status,
          resolvedAt: exitRequest.resolvedAt,
        };
      if (exitRequest.status !== "PENDING")
        throw new ConflictException("Only a pending exit request can be cancelled");
      const resolvedAt = new Date();
      const claimed = await database.tontineExitRequest.updateMany({
        where: { id: exitRequest.id, status: "PENDING" },
        data: { status: "CANCELLED", resolvedAt },
      });
      if (claimed.count !== 1)
        throw new ConflictException("Exit request changed; reload before cancelling");
      const cancelled = {
        publicReference: exitRequest.publicReference,
        status: "CANCELLED" as const,
        resolvedAt,
      };
      await database.tontineAudit.create({
        data: {
          tontineId: exitRequest.tontine.id,
          actorUserId: userId,
          action: "tontine.member.exit_request_cancelled",
          details: { exitRequestReference },
        },
      });
      if (exitRequest.tontine.creatorUserId !== userId) {
        await this.notifications.createWithClient(
          database,
          {
            recipientUserId: exitRequest.tontine.creatorUserId,
            type: "tontine.member.exit-request-cancelled",
            category: "INFORMATION",
            priority: "NORMAL",
            sensitivity: "PRIVATE",
            title: "Demande de sortie retirée",
            body: "Un membre a retiré sa demande de sortie. Son adhésion et ses obligations restent inchangées.",
            locale: "fr-FR",
            countryCode: exitRequest.tontine.countryCode,
            environment: exitRequest.tontine.environment,
            idempotencyKey: `tontine-exit-cancelled-${exitRequestReference}`,
            source: "tontine-service",
            businessReference: exitRequestReference,
          },
          userId,
        );
      }
      return cancelled;
    });
  }
  private async replacementParticipationWithClient(
    database: Prisma.TransactionClient,
    tontineId: string,
    memberId: string,
  ) {
    const holdings = await database.tontineParticipationShareHolder.findMany({
      where: { memberId, share: { tontineId, status: "ACTIVE" } },
      select: {
        share: {
          select: {
            publicReference: true,
            payoutMode: true,
            holders: { select: { memberId: true, allocationBps: true, acceptedAt: true } },
          },
        },
      },
    });
    return replacementParticipationHash(holdings);
  }
  private async replacementApprovalCurrentWithClient(
    database: Prisma.TransactionClient,
    tontineId: string,
    decisionId: string,
    rule: unknown,
  ) {
    const voters = quorumVoters(rule);
    const [members, votes] = await Promise.all([
      database.tontineMember.findMany({
        where: { tontineId, status: "ACTIVE" },
        select: { userId: true },
      }),
      database.tontineDecisionVote.findMany({
        where: { decisionId },
        select: { voterUserId: true, choice: true },
      }),
    ]);
    return (
      voters.length > 0 &&
      new Set(voters).size === voters.length &&
      voters.length === members.length &&
      members.every((member) => voters.includes(member.userId)) &&
      voters.every((voter) =>
        votes.some((vote) => vote.voterUserId === voter && vote.choice === "APPROVE"),
      )
    );
  }
  async proposeReplacement(
    userId: string,
    tontineReference: string,
    exitRequestReference: string,
    input: CreateReplacementProposalInput,
  ) {
    return this.withSerializableRetry(async (database) => {
      const now = new Date();
      const [tontine, exitRequest, candidate] = await Promise.all([
        database.tontine.findFirst({
          where: {
            publicReference: tontineReference,
            creatorUserId: userId,
            status: { in: ["ACTIVE", "PAUSED"] },
          },
          select: {
            id: true,
            publicReference: true,
            countryCode: true,
            environment: true,
            members: { where: { status: "ACTIVE" }, select: { userId: true } },
          },
        }),
        database.tontineExitRequest.findFirst({
          where: {
            publicReference: exitRequestReference,
            tontine: { publicReference: tontineReference },
            status: "PENDING",
            member: { status: "ACTIVE" },
          },
          select: { id: true, memberId: true, assessmentSnapshot: true },
        }),
        database.user.findFirst({
          where: {
            profile: { mansaIdentifier: input.candidateHandle },
            kycProfile: { status: "APPROVED" },
          },
          select: {
            id: true,
            profile: { select: { mansaIdentifier: true } },
            kycProfile: { select: { countryCode: true, expiresAt: true, level: true } },
          },
        }),
      ]);
      if (tontine === null || exitRequest === null)
        throw new UnauthorizedException("Replacement proposal is unavailable");
      const expiresAt = new Date(input.expiresAt);
      if (Number.isNaN(expiresAt.getTime()) || expiresAt <= now)
        throw new BadRequestException("Decision expiry must be in the future");
      if (candidate === null)
        throw new ConflictException("Replacement candidate is not KYC eligible");
      const candidateKyc = candidate.kycProfile;
      const candidateProfile = candidate.profile;
      if (candidateKyc === null || candidateProfile === null)
        throw new ConflictException("Replacement candidate is not KYC eligible");
      if (
        candidateKyc.countryCode !== tontine.countryCode ||
        (candidateKyc.expiresAt !== null && candidateKyc.expiresAt <= now)
      )
        throw new ConflictException("Replacement candidate is not KYC eligible");
      if (
        candidate.id === userId ||
        tontine.members.some((member) => member.userId === candidate.id)
      )
        throw new ConflictException("Replacement candidate must not already be an active member");
      const candidateMembership = await database.tontineMember.findUnique({
        where: { tontineId_userId: { tontineId: tontine.id, userId: candidate.id } },
        select: { id: true },
      });
      if (candidateMembership !== null)
        throw new ConflictException("Replacement candidate already has a tontine membership");
      if (tontine.members.length === 0)
        throw new ConflictException("A replacement proposal requires active members");
      const participationSnapshotHash = await this.replacementParticipationWithClient(
        database,
        tontine.id,
        exitRequest.memberId,
      );
      if (participationSnapshotHash === null)
        throw new ConflictException("Replacement participation allocations are invalid");
      const openProposal = await database.tontineDecision.findFirst({
        where: { tontineId: tontine.id, status: "VOTING", type: "MEMBER_REPLACEMENT" },
        select: { publicReference: true },
      });
      if (openProposal !== null)
        throw new ConflictException("A replacement proposal is already open");
      const decision = await database.tontineDecision.create({
        data: {
          publicReference: `tnd_${randomUUID().replaceAll("-", "")}`,
          tontineId: tontine.id,
          type: "MEMBER_REPLACEMENT",
          status: "VOTING",
          proposedByUserId: userId,
          payload: {
            exitRequestReference,
            exitingMemberId: exitRequest.memberId,
            participationSnapshotHash,
            replacementTransferPolicy: "FUTURE_UNSTARTED_V1",
            candidateUserId: candidate.id,
            candidateHandle: candidateProfile.mansaIdentifier,
            candidateKycLevel: candidateKyc.level,
            exitAssessment: exitRequest.assessmentSnapshot,
            execution: "REQUIRES_CANDIDATE_ACCEPTANCE_AND_FINANCIAL_SETTLEMENT",
          },
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: tontine.members.map((member) => member.userId),
            requiredApprovals: tontine.members.length,
          },
          expiresAt,
        },
        select: { publicReference: true, status: true, type: true, createdAt: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.member.replacement_proposed",
          details: {
            decisionReference: decision.publicReference,
            exitRequestReference,
            candidateUserId: candidate.id,
          },
        },
      });
      await Promise.all(
        tontine.members.map((member) =>
          this.notifications.createWithClient(
            database,
            {
              recipientUserId: member.userId,
              type: "tontine.member.replacement-vote",
              category: "INFORMATION",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Vote requis pour un remplacement",
              body: "Un remplaçant éligible est proposé. Aucune position ni obligation ne sera transférée sans votre décision et les contrôles requis.",
              locale: "fr-FR",
              countryCode: tontine.countryCode,
              environment: tontine.environment,
              idempotencyKey: `tontine-replacement-vote-${decision.publicReference}-${member.userId}`,
              source: "tontine-governance",
              businessReference: tontine.publicReference,
              correlationId: decision.publicReference,
              metadata: { decisionReference: decision.publicReference, exitRequestReference },
            },
            userId,
          ),
        ),
      );
      return decision;
    });
  }
  async replacementCandidateTerms(
    userId: string,
    tontineReference: string,
    decisionReference: string,
  ) {
    return this.withSerializableRetry((database) =>
      this.replacementCandidateTermsWithClient(
        database,
        userId,
        tontineReference,
        decisionReference,
      ),
    );
  }
  private replacementConsentWithClient(
    database: Prisma.TransactionClient,
    tontineId: string,
    userId: string,
    decisionReference: string,
  ) {
    return database.tontineAudit.findFirst({
      where: {
        tontineId,
        actorUserId: userId,
        action: "tontine.member.replacement_terms_accepted",
        details: { path: ["decisionReference"], equals: decisionReference },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, details: true },
    });
  }
  private async replacementCandidateTermsWithClient(
    database: Prisma.TransactionClient,
    userId: string,
    tontineReference: string,
    decisionReference: string,
  ) {
    const decision = await database.tontineDecision.findFirst({
      where: {
        publicReference: decisionReference,
        type: "MEMBER_REPLACEMENT",
        status: "APPROVED",
        payload: { path: ["candidateUserId"], equals: userId },
        tontine: { publicReference: tontineReference, status: { in: ["ACTIVE", "PAUSED"] } },
      },
      select: {
        payload: true,
        tontine: {
          select: {
            publicReference: true,
            name: true,
            termsVersion: true,
            id: true,
            contributionAmount: true,
            currencyCode: true,
            frequency: true,
            startDate: true,
            rotationMethod: true,
            sharePolicy: true,
            deathPolicy: true,
            governancePolicy: true,
            members: {
              where: { userId },
              select: { termsVersionAccepted: true, termsAcceptedAt: true, status: true },
            },
            ruleVersions: {
              orderBy: { version: "desc" },
              take: 1,
              select: {
                version: true,
                effectiveAt: true,
                frequencyRule: true,
                gracePeriodMinutes: true,
                latePolicyRef: true,
                replacementPolicyRef: true,
                payoutPolicyRef: true,
                policySnapshot: true,
              },
            },
          },
        },
      },
    });
    const payload = decision === null ? null : replacementPayload(decision.payload);
    if (decision === null || payload?.candidateUserId !== userId)
      throw new UnauthorizedException("Replacement terms are unavailable");
    const exit = await database.tontineExitRequest.findFirst({
      where: {
        publicReference: payload.exitRequestReference,
        status: "PENDING",
        member: {
          id: payload.exitingMemberId,
          status: "ACTIVE",
          tontine: { publicReference: tontineReference },
        },
      },
      select: { publicReference: true },
    });
    if (exit === null) throw new ConflictException("Replacement exit request is no longer pending");
    const tontine = decision.tontine;
    const now = new Date();
    const [holdings, obligations, rounds] = await Promise.all([
      database.tontineParticipationShareHolder.findMany({
        where: {
          memberId: payload.exitingMemberId,
          share: { tontine: { publicReference: tontineReference }, status: "ACTIVE" },
        },
        orderBy: { share: { shareNumber: "asc" } },
        select: {
          allocationBps: true,
          share: { select: { publicReference: true, shareNumber: true, payoutMode: true } },
        },
      }),
      database.tontineContribution.findMany({
        where: {
          memberId: payload.exitingMemberId,
          tontine: { publicReference: tontineReference },
          status: "EXPECTED",
          dueAt: { gt: now },
          round: { opensAt: { gt: now } },
          ledgerTransactionId: null,
          idempotencyKey: null,
          sourceWalletId: null,
          paymentIntentReference: null,
          pricingSnapshot: { equals: Prisma.DbNull },
        },
        orderBy: [{ dueAt: "asc" }, { publicReference: "asc" }],
        select: {
          publicReference: true,
          amountBase: true,
          amountDue: true,
          dueAt: true,
          round: { select: { roundNumber: true } },
        },
      }),
      database.tontineRound.findMany({
        where: {
          tontine: { publicReference: tontineReference },
          opensAt: { gt: now },
          payoutStatus: "NOT_READY",
          confirmedGrossAmount: 0n,
          OR: [
            { beneficiaryMemberId: payload.exitingMemberId },
            {
              beneficiaryParticipationShare: {
                status: "ACTIVE",
                holders: { some: { memberId: payload.exitingMemberId } },
              },
            },
          ],
        },
        orderBy: { roundNumber: "asc" },
        select: {
          roundNumber: true,
          dueAt: true,
          opensAt: true,
          expectedGrossAmount: true,
          beneficiaryParticipationShare: {
            select: {
              publicReference: true,
              holders: {
                where: { memberId: payload.exitingMemberId },
                select: { allocationBps: true },
              },
            },
          },
        },
      }),
    ]);
    const participationPreview = {
      shares: holdings.map(({ allocationBps, share }) => ({ ...share, allocationBps })),
      obligations: obligations.map(({ round, ...item }) => ({
        ...item,
        roundNumber: round.roundNumber,
      })),
      totalDue: obligations.reduce((total, item) => total + item.amountDue, 0n),
      executionGuaranteed: false as const,
      benefits: rounds.map((round) => {
        const allocationBps =
          round.beneficiaryParticipationShare === null
            ? 10000
            : round.beneficiaryParticipationShare.holders[0]?.allocationBps;
        if (
          allocationBps === undefined ||
          !Number.isInteger(allocationBps) ||
          allocationBps <= 0 ||
          allocationBps > 10000
        )
          throw new ConflictException("Replacement benefit allocation is incomplete");
        return {
          roundNumber: round.roundNumber,
          dueAt: round.dueAt,
          opensAt: round.opensAt,
          expectedGrossAmount: round.expectedGrossAmount,
          shareReference: round.beneficiaryParticipationShare?.publicReference ?? null,
          allocationBps,
        };
      }),
    };
    const commitmentHash = replacementCommitmentHash(
      {
        tontineReference,
        decisionReference,
        candidateUserId: userId,
        termsVersion: tontine.termsVersion,
        currencyCode: tontine.currencyCode,
      },
      participationPreview,
    );
    const recordedConsent = await this.replacementConsentWithClient(
      database,
      tontine.id,
      userId,
      decisionReference,
    );
    const consentCurrent =
      typeof recordedConsent?.details === "object" &&
      recordedConsent.details !== null &&
      !Array.isArray(recordedConsent.details) &&
      recordedConsent.details.commitmentHash === commitmentHash;
    return {
      decisionReference,
      tontineReference: tontine.publicReference,
      name: tontine.name,
      termsVersion: tontine.termsVersion,
      contribution: {
        amount: tontine.contributionAmount,
        currencyCode: tontine.currencyCode,
        frequency: tontine.frequency,
      },
      startDate: tontine.startDate,
      rotationMethod: tontine.rotationMethod,
      policies: {
        share: tontine.sharePolicy,
        death: tontine.deathPolicy,
        governance: tontine.governancePolicy,
      },
      activeRule: tontine.ruleVersions[0] ?? null,
      participationPreview,
      commitmentHash,
      acceptance: {
        acceptedVersion: tontine.members[0]?.termsVersionAccepted ?? null,
        acceptedAt: tontine.members[0]?.termsAcceptedAt ?? null,
        current:
          tontine.members[0]?.status === "REPLACEMENT_PENDING" &&
          tontine.members[0].termsVersionAccepted === tontine.termsVersion &&
          consentCurrent,
      },
      execution: "REQUIRES_CANDIDATE_ACCEPTANCE_AND_FINANCIAL_SETTLEMENT",
    };
  }
  async replacementInvitations(userId: string) {
    const decisions = await this.prisma.tontineDecision.findMany({
      where: {
        type: "MEMBER_REPLACEMENT",
        status: "APPROVED",
        payload: { path: ["candidateUserId"], equals: userId },
        tontine: { status: { in: ["ACTIVE", "PAUSED"] } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        publicReference: true,
        payload: true,
        tontine: { select: { publicReference: true, name: true } },
      },
    });
    const valid = await Promise.all(
      decisions.map(async (decision) => {
        const payload = replacementPayload(decision.payload);
        if (payload?.candidateUserId !== userId) return null;
        const exit = await this.prisma.tontineExitRequest.findFirst({
          where: {
            publicReference: payload.exitRequestReference,
            status: "PENDING",
            member: {
              id: payload.exitingMemberId,
              status: "ACTIVE",
              tontine: { publicReference: decision.tontine.publicReference },
            },
          },
          select: { publicReference: true },
        });
        return exit === null
          ? null
          : {
              decisionReference: decision.publicReference,
              tontineReference: decision.tontine.publicReference,
              name: decision.tontine.name,
            };
      }),
    );
    return valid.filter((value) => value !== null);
  }
  async acceptReplacement(
    userId: string,
    tontineReference: string,
    decisionReference: string,
    termsVersion: string,
    commitmentHash: string,
  ) {
    return this.withSerializableRetry(async (database) => {
      if (!/^[a-f0-9]{64}$/.test(commitmentHash))
        throw new BadRequestException("Replacement commitment hash is required");
      const decision = await database.tontineDecision.findFirst({
        where: {
          publicReference: decisionReference,
          type: "MEMBER_REPLACEMENT",
          status: "APPROVED",
          tontine: { publicReference: tontineReference, status: { in: ["ACTIVE", "PAUSED"] } },
        },
        select: {
          id: true,
          payload: true,
          tontine: {
            select: {
              id: true,
              termsVersion: true,
              creatorUserId: true,
              countryCode: true,
              environment: true,
            },
          },
        },
      });
      if (decision === null) throw new UnauthorizedException("Replacement approval is unavailable");
      const payload = replacementPayload(decision.payload);
      if (payload?.candidateUserId !== userId)
        throw new UnauthorizedException("Replacement acceptance is unavailable");
      if (termsVersion !== decision.tontine.termsVersion)
        throw new ConflictException("Replacement terms version does not match the tontine");
      const [candidate, exitRequest, existingMembership] = await Promise.all([
        database.kycProfile.findUnique({
          where: { userId },
          select: { status: true, countryCode: true, expiresAt: true, level: true },
        }),
        database.tontineExitRequest.findFirst({
          where: {
            publicReference: payload.exitRequestReference,
            tontineId: decision.tontine.id,
            status: "PENDING",
            member: { status: "ACTIVE" },
          },
          select: { id: true, memberId: true },
        }),
        database.tontineMember.findUnique({
          where: { tontineId_userId: { tontineId: decision.tontine.id, userId } },
          select: {
            id: true,
            status: true,
            termsVersionAccepted: true,
            termsAcceptedAt: true,
            joinedAt: true,
          },
        }),
      ]);
      const now = new Date();
      if (
        candidate?.status !== "APPROVED" ||
        candidate.countryCode !== decision.tontine.countryCode ||
        (candidate.expiresAt !== null && candidate.expiresAt <= now)
      )
        throw new ConflictException("Replacement candidate is no longer KYC eligible");
      if (exitRequest === null) throw new ConflictException("Exit request is no longer pending");
      if (exitRequest.memberId !== payload.exitingMemberId)
        throw new ConflictException("Replacement exit request does not match the approved member");
      if (
        payload.participationSnapshotHash !== null &&
        (await this.replacementParticipationWithClient(
          database,
          decision.tontine.id,
          exitRequest.memberId,
        )) !== payload.participationSnapshotHash
      )
        throw new ConflictException("Replacement participation changed since approval");
      const preview = await this.replacementCandidateTermsWithClient(
        database,
        userId,
        tontineReference,
        decisionReference,
      );
      if (preview.commitmentHash !== commitmentHash)
        throw new ConflictException("Replacement commitments changed; review the current terms");
      let previousCommitmentHash: string | null = null;
      let previousConsentReference: string | null = null;
      if (existingMembership !== null) {
        const acceptance = await this.replacementConsentWithClient(
          database,
          decision.tontine.id,
          userId,
          decisionReference,
        );
        if (acceptance === null || existingMembership.status !== "REPLACEMENT_PENDING")
          throw new ConflictException("Replacement candidate already has a tontine membership");
        previousConsentReference = acceptance.id;
        if (
          typeof acceptance.details === "object" &&
          acceptance.details !== null &&
          !Array.isArray(acceptance.details) &&
          typeof acceptance.details.commitmentHash === "string"
        )
          previousCommitmentHash = acceptance.details.commitmentHash;
        if (
          previousCommitmentHash === commitmentHash &&
          existingMembership.termsVersionAccepted === termsVersion &&
          existingMembership.termsAcceptedAt !== null
        )
          return {
            decisionReference,
            membershipStatus: existingMembership.status,
            joinedAt: existingMembership.joinedAt,
            executable: false,
          };
        const renewed = await database.tontineMember.updateMany({
          where: {
            id: existingMembership.id,
            tontineId: decision.tontine.id,
            userId,
            status: "REPLACEMENT_PENDING",
            termsAcceptedAt: existingMembership.termsAcceptedAt,
          },
          data: {
            termsVersionAccepted: termsVersion,
            termsAcceptedAt: now,
            kycLevelSnapshot: candidate.level,
          },
        });
        if (renewed.count !== 1)
          throw new ConflictException("Replacement consent changed concurrently");
      }
      const membership =
        existingMembership ??
        (await database.tontineMember.create({
          data: {
            tontineId: decision.tontine.id,
            userId,
            status: "REPLACEMENT_PENDING",
            role: "MEMBER",
            kycLevelSnapshot: candidate.level,
            joinedAt: now,
            termsVersionAccepted: termsVersion,
            termsAcceptedAt: now,
          },
          select: { id: true, status: true, joinedAt: true },
        }));
      await database.tontineAudit.create({
        data: {
          tontineId: decision.tontine.id,
          actorUserId: userId,
          action: "tontine.member.replacement_terms_accepted",
          details: {
            decisionReference,
            exitRequestReference: payload.exitRequestReference,
            termsVersion,
            commitmentHash,
            previousCommitmentHash,
            renewed: existingMembership !== null,
          },
        },
      });
      const notificationKey = createHash("sha256")
        .update(JSON.stringify({ decisionReference, commitmentHash, previousConsentReference }))
        .digest("hex");
      await this.notifications.createWithClient(
        database,
        {
          recipientUserId: decision.tontine.creatorUserId,
          type: "tontine.member.replacement-accepted",
          category: "INFORMATION",
          priority: "HIGH",
          sensitivity: "PRIVATE",
          title: "Remplaçant en attente de règlement",
          body: "Le remplaçant a accepté les règles. Le transfert de position reste bloqué jusqu’au règlement des obligations et aux contrôles requis.",
          locale: "fr-FR",
          countryCode: decision.tontine.countryCode,
          environment: decision.tontine.environment,
          idempotencyKey: `tontine-replacement-accepted-${notificationKey}`,
          source: "tontine-governance",
          businessReference: decisionReference,
        },
        userId,
      );
      return {
        decisionReference,
        membershipStatus: membership.status,
        joinedAt: membership.joinedAt,
        executable: false,
      };
    });
  }
  async replacementReadiness(userId: string, tontineReference: string, decisionReference: string) {
    return this.withSerializableRetry(async (database) => {
      const decision = await database.tontineDecision.findFirst({
        where: {
          publicReference: decisionReference,
          type: "MEMBER_REPLACEMENT",
          tontine: {
            publicReference: tontineReference,
            members: { some: { userId, status: { not: "REMOVED" } } },
          },
        },
        select: {
          id: true,
          status: true,
          quorumRule: true,
          payload: true,
          tontine: {
            select: {
              id: true,
              status: true,
              countryCode: true,
              termsVersion: true,
              currencyCode: true,
              environment: true,
              collectionLedgerAccountId: true,
            },
          },
        },
      });
      if (decision === null) throw new UnauthorizedException("Replacement decision is unavailable");
      const payload = replacementPayload(decision.payload);
      if (payload === null) throw new ConflictException("Replacement decision payload is invalid");
      const now = new Date();
      const [exitRequest, candidateMembership, candidateKyc] = await Promise.all([
        database.tontineExitRequest.findFirst({
          where: { publicReference: payload.exitRequestReference, tontineId: decision.tontine.id },
          select: {
            status: true,
            memberId: true,
            assessmentSnapshot: true,
            member: { select: { status: true, role: true, receivedTurnAt: true } },
          },
        }),
        database.tontineMember.findUnique({
          where: {
            tontineId_userId: { tontineId: decision.tontine.id, userId: payload.candidateUserId },
          },
          select: {
            id: true,
            status: true,
            termsVersionAccepted: true,
            termsAcceptedAt: true,
            rotationPosition: true,
            user: { select: { status: true } },
          },
        }),
        database.kycProfile.findUnique({
          where: { userId: payload.candidateUserId },
          select: { status: true, countryCode: true, expiresAt: true },
        }),
      ]);
      if (exitRequest === null)
        throw new ConflictException("Replacement exit request is unavailable");
      if (exitRequest.memberId !== payload.exitingMemberId)
        throw new ConflictException("Replacement exit request does not match the approved member");
      const currentParticipationHash = await this.replacementParticipationWithClient(
        database,
        decision.tontine.id,
        exitRequest.memberId,
      );
      const contributions = await database.tontineContribution.findMany({
        where: { tontineId: decision.tontine.id, memberId: exitRequest.memberId },
        select: {
          id: true,
          publicReference: true,
          status: true,
          amountBase: true,
          amountDue: true,
          dueAt: true,
          confirmedAt: true,
          ledgerTransactionId: true,
          sourceWalletId: true,
          idempotencyKey: true,
          paymentIntentReference: true,
          pricingSnapshot: true,
          round: { select: { opensAt: true } },
          sourceWallet: { select: { ledgerAccountId: true } },
        },
      });
      const ledgerIds = contributions.flatMap((item) =>
        item.status === "CONFIRMED" && item.ledgerTransactionId !== null
          ? [item.ledgerTransactionId]
          : [],
      );
      const postings =
        ledgerIds.length === 0
          ? []
          : await database.ledgerTransaction.findMany({
              where: { id: { in: ledgerIds } },
              select: {
                id: true,
                status: true,
                type: true,
                businessReference: true,
                currencyCode: true,
                countryCode: true,
                environment: true,
                entries: {
                  select: {
                    accountId: true,
                    direction: true,
                    amount: true,
                    status: true,
                    currencyCode: true,
                  },
                },
              },
            });
      const financialAssessment = assessReplacementContributions(
        contributions,
        postings,
        decision.tontine,
        now,
      );
      const candidateKycEligible =
        candidateKyc?.status === "APPROVED" &&
        candidateKyc.countryCode === decision.tontine.countryCode &&
        (candidateKyc.expiresAt === null || candidateKyc.expiresAt > now);
      const acceptance = await this.replacementConsentWithClient(
        database,
        decision.tontine.id,
        payload.candidateUserId,
        decisionReference,
      );
      const commitmentsCurrent =
        decision.status === "APPROVED" &&
        exitRequest.status === "PENDING" &&
        typeof acceptance?.details === "object" &&
        acceptance.details !== null &&
        !Array.isArray(acceptance.details) &&
        acceptance.details.commitmentHash ===
          (
            await this.replacementCandidateTermsWithClient(
              database,
              payload.candidateUserId,
              tontineReference,
              decisionReference,
            )
          ).commitmentHash;
      const transferPolicyApproved =
        typeof decision.payload === "object" &&
        decision.payload !== null &&
        !Array.isArray(decision.payload) &&
        decision.payload.replacementTransferPolicy === "FUTURE_UNSTARTED_V1";
      let transferAssessment: ReturnType<typeof planReplacementTransfer> | null = null;
      let positionEvidenceComplete = false;
      let collectiveApprovalCurrent = false;
      if (transferPolicyApproved && candidateMembership !== null) {
        collectiveApprovalCurrent = await this.replacementApprovalCurrentWithClient(
          database,
          decision.tontine.id,
          decision.id,
          decision.quorumRule,
        );
        const rounds = await database.tontineRound.findMany({
          where: {
            tontineId: decision.tontine.id,
            OR: [
              { beneficiaryMemberId: exitRequest.memberId },
              {
                beneficiaryParticipationShare: {
                  holders: { some: { memberId: exitRequest.memberId } },
                },
              },
            ],
          },
          select: {
            id: true,
            opensAt: true,
            payoutStatus: true,
            confirmedGrossAmount: true,
            beneficiaryMemberId: true,
            beneficiaryParticipationShareId: true,
            ...beneficiaryRoundSelect,
            contributions: {
              select: { status: true, ledgerTransactionId: true, idempotencyKey: true },
            },
          },
        });
        const holdingCount = await database.tontineParticipationShareHolder.count({
          where: {
            memberId: exitRequest.memberId,
            share: { tontineId: decision.tontine.id, status: "ACTIVE" },
          },
        });
        const candidateContributionCount = await database.tontineContribution.count({
          where: { tontineId: decision.tontine.id, memberId: candidateMembership.id },
        });
        positionEvidenceComplete =
          candidateContributionCount === 0 &&
          candidateMembership.rotationPosition === null &&
          candidateMembership.user.status === "ACTIVE" &&
          exitRequest.member.status === "ACTIVE" &&
          rounds.every((round) => assessTontineBeneficiaries(round, now).allocationValid) &&
          new Set(
            rounds.flatMap((round) =>
              round.beneficiaryParticipationShareId === null
                ? []
                : [round.beneficiaryParticipationShareId],
            ),
          ).size === holdingCount;
        transferAssessment = planReplacementTransfer({
          exitingMemberId: exitRequest.memberId,
          candidateMemberId: candidateMembership.id,
          receivedTurnAt: exitRequest.member.receivedTurnAt,
          exitingRole: exitRequest.member.role,
          ledgerVerified: financialAssessment.contributionsLedgerVerified,
          contributions,
          rounds,
          now,
        });
      }
      const candidateTermsAccepted =
        candidateMembership?.status === "REPLACEMENT_PENDING" &&
        candidateMembership.termsVersionAccepted === decision.tontine.termsVersion &&
        candidateMembership.termsAcceptedAt !== null &&
        commitmentsCurrent;
      const participationUnchanged =
        payload.participationSnapshotHash !== null &&
        currentParticipationHash === payload.participationSnapshotHash;
      const executable =
        decision.status === "APPROVED" &&
        collectiveApprovalCurrent &&
        exitRequest.status === "PENDING" &&
        ["ACTIVE", "PAUSED"].includes(decision.tontine.status) &&
        candidateTermsAccepted &&
        candidateKycEligible &&
        participationUnchanged &&
        positionEvidenceComplete &&
        transferAssessment?.executable === true;
      return {
        decisionStatus: decision.status,
        requirements: {
          collectiveApprovalRecorded: decision.status === "APPROVED",
          collectiveApprovalCurrent,
          exitRequestPending: exitRequest.status === "PENDING",
          participationUnchanged,
          candidateTermsAccepted,
          candidateKycEligible,
          unresolvedContributionCount: financialAssessment.unresolvedContributionCount,
          financialSettlementConfirmed: transferAssessment?.executable === true,
          transferPolicyApproved,
          positionEvidenceComplete,
          manualReviewRequired:
            transferAssessment?.manualReviewRequired === true || !transferPolicyApproved,
        },
        exitAssessment: exitRequest.assessmentSnapshot,
        financialAssessment,
        transferAssessment,
        executable,
      };
    });
  }
  async executeReplacement(userId: string, tontineReference: string, decisionReference: string) {
    return this.withSerializableRetry(async (database) => {
      const decision = await database.tontineDecision.findFirst({
        where: {
          publicReference: decisionReference,
          type: "MEMBER_REPLACEMENT",
          tontine: { publicReference: tontineReference, creatorUserId: userId },
        },
        select: {
          id: true,
          status: true,
          quorumRule: true,
          payload: true,
          tontine: {
            select: {
              id: true,
              status: true,
              creatorUserId: true,
              termsVersion: true,
              countryCode: true,
              currencyCode: true,
              environment: true,
              collectionLedgerAccountId: true,
            },
          },
        },
      });
      if (decision === null)
        throw new UnauthorizedException("Replacement execution is unavailable");
      if (decision.status === "EXECUTED") {
        const audit = await database.tontineAudit.findFirst({
          where: {
            tontineId: decision.tontine.id,
            action: "tontine.member.replacement_executed",
            details: { path: ["decisionReference"], equals: decisionReference },
          },
          select: { createdAt: true },
        });
        if (audit === null)
          throw new ConflictException("Replacement execution evidence is unavailable");
        return { decisionReference, status: "EXECUTED", executedAt: audit.createdAt };
      }
      if (decision.status !== "APPROVED" || !["ACTIVE", "PAUSED"].includes(decision.tontine.status))
        throw new ConflictException("Replacement is not approved for an active tontine");
      if (
        !(await this.replacementApprovalCurrentWithClient(
          database,
          decision.tontine.id,
          decision.id,
          decision.quorumRule,
        ))
      )
        throw new ConflictException("Replacement collective approval is no longer current");
      const payload = replacementPayload(decision.payload);
      if (!payload?.participationSnapshotHash)
        throw new ConflictException("Replacement approval is incomplete");
      const now = new Date();
      const [exitRequest, exiting, candidate, kyc, consent] = await Promise.all([
        database.tontineExitRequest.findFirst({
          where: {
            publicReference: payload.exitRequestReference,
            tontineId: decision.tontine.id,
            memberId: payload.exitingMemberId,
            status: "PENDING",
          },
          select: { id: true },
        }),
        database.tontineMember.findFirst({
          where: { id: payload.exitingMemberId, tontineId: decision.tontine.id, status: "ACTIVE" },
          select: {
            id: true,
            userId: true,
            role: true,
            receivedTurnAt: true,
            rotationPosition: true,
          },
        }),
        database.tontineMember.findUnique({
          where: {
            tontineId_userId: { tontineId: decision.tontine.id, userId: payload.candidateUserId },
          },
          select: {
            id: true,
            status: true,
            termsVersionAccepted: true,
            termsAcceptedAt: true,
            rotationPosition: true,
            user: { select: { status: true } },
          },
        }),
        database.kycProfile.findUnique({
          where: { userId: payload.candidateUserId },
          select: { status: true, countryCode: true, expiresAt: true },
        }),
        this.replacementConsentWithClient(
          database,
          decision.tontine.id,
          payload.candidateUserId,
          decisionReference,
        ),
      ]);
      if (
        exitRequest === null ||
        exiting === null ||
        candidate?.status !== "REPLACEMENT_PENDING" ||
        candidate.termsVersionAccepted !== decision.tontine.termsVersion ||
        candidate.termsAcceptedAt === null ||
        candidate.rotationPosition !== null ||
        consent === null
      )
        throw new ConflictException("Replacement membership or consent is unavailable");
      if (
        candidate.user.status !== "ACTIVE" ||
        candidate.id === exiting.id ||
        kyc?.status !== "APPROVED" ||
        kyc.countryCode !== decision.tontine.countryCode ||
        (kyc.expiresAt !== null && kyc.expiresAt <= now)
      )
        throw new ConflictException("Replacement candidate is not KYC eligible");
      if (
        (await this.replacementParticipationWithClient(
          database,
          decision.tontine.id,
          exiting.id,
        )) !== payload.participationSnapshotHash
      )
        throw new ConflictException("Replacement participation changed since approval");
      const acceptedCommitments = await this.replacementCandidateTermsWithClient(
        database,
        payload.candidateUserId,
        tontineReference,
        decisionReference,
      );
      if (
        typeof consent.details !== "object" ||
        consent.details === null ||
        Array.isArray(consent.details) ||
        consent.details.commitmentHash !== acceptedCommitments.commitmentHash
      )
        throw new ConflictException("Replacement commitments changed since consent");
      const [contributions, rounds, holdings, candidateContributions] = await Promise.all([
        database.tontineContribution.findMany({
          where: { tontineId: decision.tontine.id, memberId: exiting.id },
          select: {
            id: true,
            publicReference: true,
            status: true,
            amountBase: true,
            amountDue: true,
            dueAt: true,
            confirmedAt: true,
            ledgerTransactionId: true,
            idempotencyKey: true,
            sourceWalletId: true,
            paymentIntentReference: true,
            pricingSnapshot: true,
            sourceWallet: { select: { ledgerAccountId: true } },
            round: { select: { opensAt: true } },
          },
        }),
        database.tontineRound.findMany({
          where: {
            tontineId: decision.tontine.id,
            OR: [
              { beneficiaryMemberId: exiting.id },
              { beneficiaryParticipationShare: { holders: { some: { memberId: exiting.id } } } },
            ],
          },
          select: {
            id: true,
            opensAt: true,
            payoutStatus: true,
            confirmedGrossAmount: true,
            beneficiaryMemberId: true,
            beneficiaryParticipationShareId: true,
            ...beneficiaryRoundSelect,
            contributions: {
              select: { status: true, ledgerTransactionId: true, idempotencyKey: true },
            },
          },
        }),
        database.tontineParticipationShareHolder.findMany({
          where: {
            memberId: exiting.id,
            share: { tontineId: decision.tontine.id, status: "ACTIVE" },
          },
          select: { id: true, shareId: true, allocationBps: true, acceptedAt: true },
        }),
        database.tontineContribution.count({
          where: { tontineId: decision.tontine.id, memberId: candidate.id },
        }),
      ]);
      if (
        candidateContributions !== 0 ||
        rounds.some((round) => !assessTontineBeneficiaries(round, now).allocationValid)
      )
        throw new ConflictException("Replacement position evidence is inconsistent");
      const ledgerIds = contributions.flatMap((item) =>
        item.status === "CONFIRMED" && item.ledgerTransactionId !== null
          ? [item.ledgerTransactionId]
          : [],
      );
      const postings =
        ledgerIds.length === 0
          ? []
          : await database.ledgerTransaction.findMany({
              where: { id: { in: ledgerIds } },
              select: {
                id: true,
                status: true,
                type: true,
                businessReference: true,
                currencyCode: true,
                countryCode: true,
                environment: true,
                entries: {
                  select: {
                    accountId: true,
                    direction: true,
                    amount: true,
                    status: true,
                    currencyCode: true,
                  },
                },
              },
            });
      const financial = assessReplacementContributions(
        contributions,
        postings,
        decision.tontine,
        now,
      );
      const plan = planReplacementTransfer({
        exitingMemberId: exiting.id,
        candidateMemberId: candidate.id,
        receivedTurnAt: exiting.receivedTurnAt,
        exitingRole: exiting.role,
        ledgerVerified: financial.contributionsLedgerVerified,
        contributions,
        rounds,
        now,
      });
      const currentPolicy =
        typeof decision.payload === "object" &&
        decision.payload !== null &&
        !Array.isArray(decision.payload) &&
        decision.payload.replacementTransferPolicy === "FUTURE_UNSTARTED_V1";
      if (plan.manualReviewRequired || !currentPolicy) {
        let review = await database.tontineDispute.findFirst({
          where: {
            tontineId: decision.tontine.id,
            type: "OTHER_ALLOWED",
            subjectReference: decisionReference,
          },
          select: { publicReference: true },
        });
        if (review === null) {
          review = await database.tontineDispute.create({
            data: {
              publicReference: `tndsp_${randomUUID().replaceAll("-", "")}`,
              tontineId: decision.tontine.id,
              openedByUserId: userId,
              type: "OTHER_ALLOWED",
              subjectReference: decisionReference,
              reason: `Revue préalable au remplacement : ${[...plan.reasons, ...(!currentPolicy ? ["TRANSFER_POLICY_NOT_APPROVED"] : [])].join(", ")}`,
            },
            select: { publicReference: true },
          });
          await database.tontineAudit.create({
            data: {
              tontineId: decision.tontine.id,
              actorUserId: userId,
              action: "tontine.member.replacement_manual_review_required",
              details: {
                decisionReference,
                reviewReference: review.publicReference,
                reasons: plan.reasons,
              },
            },
          });
          await this.notifications.createWithClient(
            database,
            {
              recipientUserId: userId,
              type: "tontine.member.replacement-manual-review",
              category: "COMPLIANCE",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Remplacement en revue",
              body: "Un dossier de revue a été ouvert. Aucun engagement ni montant n’a été transféré.",
              locale: "fr-FR",
              countryCode: decision.tontine.countryCode,
              environment: decision.tontine.environment,
              idempotencyKey: `tontine-replacement-review-${decisionReference}`,
              source: "tontine-governance",
              businessReference: review.publicReference,
            },
            userId,
          );
        }
        return {
          decisionReference,
          status: "REQUIRES_MANUAL_REVIEW",
          reviewReference: review.publicReference,
        };
      }
      if (!plan.executable)
        throw new ConflictException(`Replacement is blocked: ${plan.reasons.join(", ")}`);
      const coveredShares = new Set(rounds.map((round) => round.beneficiaryParticipationShareId));
      if (holdings.some((holder) => !coveredShares.has(holder.shareId)))
        throw new ConflictException("Replacement share turns are incomplete");
      const claim = await database.tontineDecision.updateMany({
        where: { id: decision.id, status: "APPROVED" },
        data: { status: "EXECUTED" },
      });
      if (claim.count !== 1)
        throw new ConflictException("Replacement execution was already claimed");
      const retired = await database.tontineMember.updateMany({
        where: { id: exiting.id, status: "ACTIVE", receivedTurnAt: null },
        data: { status: "REPLACED", exitAt: now, rotationPosition: null },
      });
      if (retired.count !== 1)
        throw new ConflictException("Exiting member changed during replacement");
      const activated = await database.tontineMember.updateMany({
        where: {
          id: candidate.id,
          status: "REPLACEMENT_PENDING",
          termsVersionAccepted: decision.tontine.termsVersion,
          termsAcceptedAt: candidate.termsAcceptedAt,
        },
        data: { status: "ACTIVE", rotationPosition: exiting.rotationPosition },
      });
      if (activated.count !== 1)
        throw new ConflictException("Replacement candidate changed during execution");
      const transferred = await database.tontineContribution.updateMany({
        where: {
          id: { in: plan.contributionIds },
          tontineId: decision.tontine.id,
          memberId: exiting.id,
          status: "EXPECTED",
          ledgerTransactionId: null,
          confirmedAt: null,
          idempotencyKey: null,
          sourceWalletId: null,
          paymentIntentReference: null,
          round: { opensAt: { gt: now } },
        },
        data: { memberId: candidate.id },
      });
      if (transferred.count !== plan.contributionIds.length)
        throw new ConflictException("Future contributions changed during replacement");
      for (const round of plan.rounds) {
        const changed = await database.tontineRound.updateMany({
          where: {
            id: round.id,
            tontineId: decision.tontine.id,
            opensAt: { gt: now },
            payoutStatus: "NOT_READY",
            confirmedGrossAmount: 0n,
            contributions: {
              every: { status: "EXPECTED", ledgerTransactionId: null, idempotencyKey: null },
            },
          },
          data: {
            beneficiaryMemberId: round.beneficiaryMemberId,
            ...(round.beneficiaryAllocationSnapshot === null
              ? {}
              : { beneficiaryAllocationSnapshot: round.beneficiaryAllocationSnapshot }),
          },
        });
        if (changed.count !== 1)
          throw new ConflictException("Future beneficiary changed during replacement");
      }
      for (const holder of holdings) {
        const changed = await database.tontineParticipationShareHolder.updateMany({
          where: {
            id: holder.id,
            memberId: exiting.id,
            allocationBps: holder.allocationBps,
            acceptedAt: holder.acceptedAt,
          },
          data: { memberId: candidate.id, acceptedAt: candidate.termsAcceptedAt },
        });
        if (changed.count !== 1)
          throw new ConflictException("Shared participation changed during replacement");
      }
      const resolved = await database.tontineExitRequest.updateMany({
        where: { id: exitRequest.id, status: "PENDING" },
        data: { status: "APPROVED", resolvedAt: now },
      });
      if (resolved.count !== 1)
        throw new ConflictException("Exit request changed during replacement");
      await database.tontineAudit.create({
        data: {
          tontineId: decision.tontine.id,
          actorUserId: userId,
          action: "tontine.member.replacement_executed",
          createdAt: now,
          details: {
            decisionReference,
            exitRequestReference: payload.exitRequestReference,
            exitingMemberId: exiting.id,
            candidateMemberId: candidate.id,
            policy: "FUTURE_UNSTARTED_V1",
            previousRotationPosition: exiting.rotationPosition,
            transferredContributionIds: plan.contributionIds,
            transferredRoundIds: plan.rounds.map((round) => round.id),
            transferredShareIds: holdings.map((holder) => holder.shareId),
            previousParticipationHash: payload.participationSnapshotHash,
            previousRoundAllocations: rounds.map((round) => ({
              id: round.id,
              beneficiaryMemberId: round.beneficiaryMemberId,
              allocation: round.beneficiaryAllocationSnapshot,
            })),
            previousShareAllocations: holdings.map((holder) => ({
              shareId: holder.shareId,
              memberId: exiting.id,
              allocationBps: holder.allocationBps,
              acceptedAt: holder.acceptedAt?.toISOString() ?? null,
            })),
            executedAt: now.toISOString(),
          },
        },
      });
      await Promise.all(
        [...new Set([userId, exiting.userId, payload.candidateUserId])].map((recipientUserId) =>
          this.notifications.createWithClient(
            database,
            {
              recipientUserId,
              type: "tontine.member.replaced",
              category: "INFORMATION",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Remplacement confirmé",
              body: "Seuls les engagements futurs non commencés ont été transférés. L’historique financier reste inchangé.",
              locale: "fr-FR",
              countryCode: decision.tontine.countryCode,
              environment: decision.tontine.environment,
              idempotencyKey: `tontine-replacement-executed-${decisionReference}-${recipientUserId}`,
              source: "tontine-governance",
              businessReference: decisionReference,
            },
            userId,
          ),
        ),
      );
      return { decisionReference, status: "EXECUTED", executedAt: now };
    });
  }
  async quoteContribution(
    userId: string,
    contributionReference: string,
    input: QuoteTontineContributionInput,
  ) {
    const contribution = await this.prisma.tontineContribution.findFirst({
      where: { publicReference: contributionReference, member: { userId, status: "ACTIVE" } },
      select: {
        publicReference: true,
        status: true,
        amountBase: true,
        dueAt: true,
        tontine: {
          select: { status: true, currencyCode: true, countryCode: true, environment: true },
        },
      },
    });
    if (contribution === null) throw new UnauthorizedException("Contribution is unavailable");
    if (contribution.tontine.status !== "ACTIVE")
      throw new ConflictException("Tontine is not active");
    if (
      contribution.status !== "EXPECTED" &&
      contribution.status !== "LATE" &&
      contribution.status !== "GRACE_PERIOD"
    )
      throw new ConflictException("Contribution cannot be quoted from its current state");
    const wallet = await this.prisma.wallet.findFirst({
      where: {
        id: input.sourceWalletId,
        ownerUserId: userId,
        status: "ACTIVE",
        type: { in: ["MAIN", "SECONDARY"] },
        currencyCode: contribution.tontine.currencyCode,
        countryCode: contribution.tontine.countryCode,
        environment: contribution.tontine.environment,
      },
      select: { id: true },
    });
    if (wallet === null)
      throw new ConflictException("Source wallet is unavailable for this contribution");
    const pricing = await this.resolveContributionPricing(
      contribution.amountBase,
      contribution.tontine.currencyCode,
      contribution.tontine.countryCode,
      contribution.tontine.environment,
    );
    return {
      contributionReference: contribution.publicReference,
      sourceWalletId: wallet.id,
      currencyCode: contribution.tontine.currencyCode,
      dueAt: contribution.dueAt,
      amountBase: contribution.amountBase,
      feeAmount: pricing.feeAmount,
      taxAmount: pricing.taxAmount,
      totalAmount: contribution.amountBase + pricing.feeAmount + pricing.taxAmount,
      paymentMethod: "MANSA_INTERNAL_TRANSFER",
      feeBreakdownAvailable: true,
      requiresExplicitConfirmation: true,
    };
  }
  async initiateContributionIdempotent(
    userId: string,
    contributionReference: string,
    input: InitiateTontineContributionInput,
    headerKey: unknown,
  ) {
    const key = requireIdempotencyKey(headerKey);
    if (key !== input.idempotencyKey)
      throw new ConflictException("Header and body idempotency keys must match");
    return this.contributionIdempotent(userId, contributionReference, key, input);
  }

  async settleContributionIdempotent(
    userId: string,
    contributionReference: string,
    headerKey: unknown,
    body: unknown = {},
  ) {
    const key = requireIdempotencyKey(headerKey);
    // Settlement uses the persisted initiation snapshot, never a new amount or wallet.
    if (
      body === null ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).length !== 0
    )
      throw new BadRequestException("Contribution settlement requires an empty body");
    return this.contributionIdempotent(userId, contributionReference, key);
  }

  private async contributionIdempotent(
    userId: string,
    contributionReference: string,
    key: string,
    input?: InitiateTontineContributionInput,
  ) {
    // A cached result is private to the currently active contribution member.
    const owned = await this.prisma.tontineContribution.findFirst({
      where: { publicReference: contributionReference, member: { userId, status: "ACTIVE" } },
      select: { tontine: { select: { environment: true } } },
    });
    if (owned === null) throw new UnauthorizedException("Contribution is unavailable");
    const direction = input === undefined ? "settle" : "initiate";
    try {
      const response = await withSerializationRetry(() =>
        executeFinancialIdempotency(
          this.prisma,
          {
            userId,
            route: `POST /v1/tontines/contributions/:contributionReference/${direction}`,
            key,
            request: {
              contributionReference,
              environment: owned.tontine.environment,
              ...(input === undefined
                ? {}
                : { sourceWalletId: input.sourceWalletId, idempotencyKey: input.idempotencyKey }),
            },
          },
          async (database) => {
            const result =
              input === undefined
                ? await this.settleContributionWithClient(database, userId, contributionReference)
                : await this.initiateContributionWithClient(
                    database,
                    userId,
                    contributionReference,
                    input,
                  );
            // Match the existing HTTP BigInt/date representation, including on the first response.
            const json = JSON.stringify(result, (_name, value: unknown) =>
              typeof value === "bigint" ? value.toString() : value,
            );
            return { status: 201, body: JSON.parse(json) as Prisma.JsonValue };
          },
          "Serializable",
        ),
      );
      return response.body;
    } catch (error) {
      if (
        isSerializationConflict(error) ||
        (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")
      )
        throw new ConflictException("Contribution is being processed; retry the same request");
      throw error;
    }
  }

  async initiateContribution(
    userId: string,
    contributionReference: string,
    input: InitiateTontineContributionInput,
  ) {
    return this.prisma.$transaction(
      (database) =>
        this.initiateContributionWithClient(database, userId, contributionReference, input),
      { isolationLevel: "Serializable" },
    );
  }

  private async initiateContributionWithClient(
    database: Prisma.TransactionClient,
    userId: string,
    contributionReference: string,
    input: InitiateTontineContributionInput,
  ) {
    const contribution = await database.tontineContribution.findFirst({
      where: { publicReference: contributionReference, member: { userId, status: "ACTIVE" } },
      select: {
        id: true,
        publicReference: true,
        amountDue: true,
        status: true,
        idempotencyKey: true,
        sourceWalletId: true,
        amountBase: true,
        dueAt: true,
        tontine: {
          select: {
            id: true,
            status: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
          },
        },
      },
    });
    if (contribution === null) throw new UnauthorizedException("Contribution is unavailable");
    if (contribution.idempotencyKey === input.idempotencyKey) {
      if (contribution.sourceWalletId !== input.sourceWalletId)
        throw new ConflictException(
          "Contribution idempotency key was reused with another source wallet",
        );
      return {
        publicReference: contribution.publicReference,
        amountDue: contribution.amountDue,
        status: contribution.status,
        dueAt: contribution.dueAt,
        sourceWalletId: contribution.sourceWalletId,
        idempotencyKey: contribution.idempotencyKey,
      };
    }
    if (contribution.idempotencyKey !== null)
      throw new ConflictException(
        "Contribution has already been initiated with another idempotency key",
      );
    if (contribution.tontine.status !== "ACTIVE")
      throw new ConflictException("Tontine is not active");
    if (
      contribution.status !== "EXPECTED" &&
      contribution.status !== "LATE" &&
      contribution.status !== "GRACE_PERIOD"
    )
      throw new ConflictException("Contribution cannot be initiated from its current state");
    const wallet = await database.wallet.findFirst({
      where: {
        id: input.sourceWalletId,
        ownerUserId: userId,
        status: "ACTIVE",
        type: { in: ["MAIN", "SECONDARY"] },
        currencyCode: contribution.tontine.currencyCode,
        countryCode: contribution.tontine.countryCode,
        environment: contribution.tontine.environment,
      },
      select: { id: true },
    });
    if (wallet === null)
      throw new ConflictException("Source wallet is unavailable for this contribution");
    const pricing = await this.resolveContributionPricing(
      contribution.amountBase,
      contribution.tontine.currencyCode,
      contribution.tontine.countryCode,
      contribution.tontine.environment,
      database,
    );
    const claimed = await database.tontineContribution.updateMany({
      where: {
        id: contribution.id,
        idempotencyKey: null,
        status: { in: ["EXPECTED", "LATE", "GRACE_PERIOD"] },
        member: { userId, status: "ACTIVE" },
        tontine: { status: "ACTIVE" },
      },
      data: {
        sourceWalletId: wallet.id,
        idempotencyKey: input.idempotencyKey,
        feeAmount: pricing.feeAmount,
        taxAmount: pricing.taxAmount,
        amountDue: contribution.amountBase + pricing.feeAmount + pricing.taxAmount,
        pricingSnapshot: {
          feeAmount: pricing.feeAmount.toString(),
          taxAmount: pricing.taxAmount.toString(),
          commissionAmount: pricing.commissionAmount.toString(),
          feeRevenueLedgerAccountId: pricing.feeRevenueLedgerAccountId,
          taxLedgerAccountId: pricing.taxLedgerAccountId,
          commissionLedgerAccountId: pricing.commissionLedgerAccountId,
        },
        status: "INITIATED",
      },
    });
    if (claimed.count !== 1)
      throw new ConflictException(
        "Contribution initiation was already claimed or is no longer permitted",
      );
    await database.tontineAudit.create({
      data: {
        tontineId: contribution.tontine.id,
        actorUserId: userId,
        action: "tontine.contribution.initiate",
        details: {
          contributionReference: contribution.publicReference,
          sourceWalletId: wallet.id,
          amountBase: contribution.amountBase.toString(),
          amountDue: (contribution.amountBase + pricing.feeAmount + pricing.taxAmount).toString(),
        },
      },
    });
    return database.tontineContribution.findUniqueOrThrow({
      where: { id: contribution.id },
      select: {
        publicReference: true,
        amountDue: true,
        status: true,
        dueAt: true,
        sourceWalletId: true,
        idempotencyKey: true,
      },
    });
  }
  async settleContribution(userId: string, contributionReference: string) {
    return this.prisma.$transaction(
      (database) => this.settleContributionWithClient(database, userId, contributionReference),
      { isolationLevel: "Serializable" },
    );
  }

  private async settleContributionWithClient(
    database: Prisma.TransactionClient,
    userId: string,
    contributionReference: string,
  ) {
    const contribution = await database.tontineContribution.findFirst({
      where: { publicReference: contributionReference, member: { userId, status: "ACTIVE" } },
      select: {
        id: true,
        publicReference: true,
        amountBase: true,
        amountDue: true,
        confirmedAt: true,
        feeAmount: true,
        taxAmount: true,
        pricingSnapshot: true,
        status: true,
        idempotencyKey: true,
        sourceWallet: {
          select: {
            id: true,
            ledgerAccountId: true,
            ownerUserId: true,
            status: true,
            type: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
          },
        },
        roundId: true,
        tontine: {
          select: {
            id: true,
            status: true,
            publicReference: true,
            collectionLedgerAccountId: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
          },
        },
      },
    });
    if (contribution === null) throw new UnauthorizedException("Contribution is unavailable");
    if (contribution.status === "CONFIRMED")
      return {
        publicReference: contribution.publicReference,
        amountDue: contribution.amountDue,
        status: contribution.status,
        confirmedAt: contribution.confirmedAt,
      };
    if (contribution.tontine.status !== "ACTIVE")
      throw new ConflictException("Tontine is not active");
    if (
      contribution.status !== "INITIATED" ||
      contribution.idempotencyKey === null ||
      contribution.sourceWallet === null ||
      contribution.tontine.collectionLedgerAccountId === null
    )
      throw new ConflictException("Contribution is not ready for settlement");
    const wallet = contribution.sourceWallet;
    if (
      wallet.ownerUserId !== userId ||
      wallet.status !== "ACTIVE" ||
      (wallet.type !== "MAIN" && wallet.type !== "SECONDARY") ||
      wallet.currencyCode !== contribution.tontine.currencyCode ||
      wallet.countryCode !== contribution.tontine.countryCode ||
      wallet.environment !== contribution.tontine.environment
    )
      throw new ConflictException("Source wallet is unavailable for this contribution");
    const pricing = contributionPricingSnapshot(contribution.pricingSnapshot);
    if (pricing === null)
      throw new ConflictException("Contribution pricing snapshot is unavailable");
    if (
      pricing.feeAmount !== contribution.feeAmount ||
      pricing.taxAmount !== contribution.taxAmount
    )
      throw new ConflictException("Contribution pricing evidence is inconsistent");
    const totalDebit = contribution.amountBase + pricing.feeAmount + pricing.taxAmount;
    if (
      contribution.amountBase <= 0n ||
      contribution.amountDue !== totalDebit ||
      pricing.commissionAmount > pricing.feeAmount ||
      (pricing.taxAmount > 0n && pricing.taxLedgerAccountId === null) ||
      (pricing.commissionAmount > 0n && pricing.commissionLedgerAccountId === null)
    )
      throw new ConflictException("Contribution pricing evidence is inconsistent");
    const totals = await database.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId: contribution.sourceWallet.ledgerAccountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    if (!hasSufficientExactLedgerBalance(totals, totalDebit))
      throw new ConflictException("Insufficient available balance");
    const ledgerTransaction = await this.ledger.postTransactionWithClient(
      database,
      {
        journalCode: "GENERAL",
        type: "TONTINE_CONTRIBUTION",
        businessReference: contribution.publicReference,
        idempotencyKey: `tontine:${contribution.publicReference}`,
        currencyCode: contribution.tontine.currencyCode,
        countryCode: contribution.tontine.countryCode,
        environment: contribution.tontine.environment,
        description: `Cotisation tontine ${contribution.tontine.publicReference}`,
        correlationId: contribution.id,
        source: "tontine-service",
        effectiveAt: new Date().toISOString(),
        entries: [
          {
            accountId: contribution.sourceWallet.ledgerAccountId,
            direction: "DEBIT",
            amount: totalDebit.toString(),
            label: "Cotisation tontine",
          },
          {
            accountId: contribution.tontine.collectionLedgerAccountId,
            direction: "CREDIT",
            amount: contribution.amountBase.toString(),
            label: "Collecte tontine",
          },
          ...(pricing.feeAmount > pricing.commissionAmount
            ? [
                {
                  accountId: pricing.feeRevenueLedgerAccountId,
                  direction: "CREDIT" as const,
                  amount: (pricing.feeAmount - pricing.commissionAmount).toString(),
                  label: "Frais cotisation tontine",
                },
              ]
            : []),
          ...(pricing.commissionAmount > 0n && pricing.commissionLedgerAccountId !== null
            ? [
                {
                  accountId: pricing.commissionLedgerAccountId,
                  direction: "CREDIT" as const,
                  amount: pricing.commissionAmount.toString(),
                  label: "Commission cotisation tontine",
                },
              ]
            : []),
          ...(pricing.taxAmount > 0n && pricing.taxLedgerAccountId !== null
            ? [
                {
                  accountId: pricing.taxLedgerAccountId,
                  direction: "CREDIT" as const,
                  amount: pricing.taxAmount.toString(),
                  label: "Taxe cotisation tontine",
                },
              ]
            : []),
        ],
      },
      userId,
    );
    if (!isPostedLedgerResult(ledgerTransaction))
      throw new ConflictException("Ledger transaction could not be reloaded");
    const confirmedAt = new Date();
    const claimed = await database.tontineContribution.updateMany({
      where: {
        id: contribution.id,
        status: "INITIATED",
        idempotencyKey: contribution.idempotencyKey,
        member: { userId, status: "ACTIVE" },
        tontine: { status: "ACTIVE" },
      },
      data: { status: "CONFIRMED", confirmedAt, ledgerTransactionId: ledgerTransaction.id },
    });
    if (claimed.count !== 1)
      throw new ConflictException(
        "Contribution confirmation was already claimed or is no longer permitted",
      );
    const confirmed = {
      publicReference: contribution.publicReference,
      amountDue: totalDebit,
      status: "CONFIRMED" as const,
      confirmedAt,
    };
    await database.tontineRound.update({
      where: { id: contribution.roundId },
      data: { confirmedGrossAmount: { increment: contribution.amountBase } },
    });
    await database.tontineAudit.create({
      data: {
        tontineId: contribution.tontine.id,
        actorUserId: userId,
        action: "tontine.contribution.confirm",
        details: {
          contributionReference: contribution.publicReference,
          ledgerTransactionId: ledgerTransaction.id,
          amountBase: contribution.amountBase.toString(),
        },
      },
    });
    const receiptSnapshot = {
      contributionReference: contribution.publicReference,
      tontineReference: contribution.tontine.publicReference,
      amountBase: contribution.amountBase.toString(),
      feeAmount: pricing.feeAmount.toString(),
      taxAmount: pricing.taxAmount.toString(),
      totalAmount: totalDebit.toString(),
      ledgerTransactionId: ledgerTransaction.id,
    };
    const document = await database.financialDocument.create({
      data: {
        publicReference: `fnd_${randomUUID().replaceAll("-", "")}`,
        userId,
        walletId: contribution.sourceWallet.id,
        documentType: "PAYMENT_RECEIPT",
        status: "GENERATING",
        countryCode: contribution.tontine.countryCode,
        currencyCode: contribution.tontine.currencyCode,
        periodStart: new Date(),
        periodEnd: new Date(),
        sourceSnapshot: receiptSnapshot,
        sourceSnapshotHash: createHash("sha256")
          .update(JSON.stringify(receiptSnapshot))
          .digest("hex"),
      },
      select: { id: true, publicReference: true },
    });
    await database.financialDocumentAudit.create({
      data: {
        documentId: document.id,
        actorUserId: userId,
        action: "financial_document.tontine_receipt.requested",
        details: {
          contributionReference: contribution.publicReference,
          ledgerTransactionId: ledgerTransaction.id,
        },
      },
    });
    await this.notifications.createWithClient(
      database,
      {
        recipientUserId: userId,
        type: "tontine.contribution.confirmed",
        category: "TRANSACTION",
        priority: "HIGH",
        sensitivity: "PRIVATE",
        title: "Cotisation confirmée",
        body: `Votre cotisation à ${contribution.tontine.publicReference} a été confirmée.`,
        locale: "fr-FR",
        countryCode: contribution.tontine.countryCode,
        environment: contribution.tontine.environment,
        idempotencyKey: `tontine-confirmed-${contribution.publicReference}`,
        source: "tontine-service",
        businessReference: contribution.publicReference,
        correlationId: ledgerTransaction.id,
        metadata: { receiptReference: document.publicReference },
      },
      userId,
    );
    return confirmed;
  }
  private async resolveContributionPricing(
    amount: bigint,
    currencyCode: string,
    countryCode: string,
    environment: string,
    database: Pick<Prisma.TransactionClient, "payOperatingContext"> = this.prisma,
  ) {
    const now = new Date();
    const contexts = await database.payOperatingContext.findMany({
      where: {
        countryCode,
        currencyCode,
        environment,
        status: "ACTIVE",
        allowedPaymentMethods: { has: "MANSA_INTERNAL_TRANSFER" },
      },
      include: {
        methodCapabilities: { where: { method: "MANSA_INTERNAL_TRANSFER" } },
        transferPricingLedgerBinding: true,
        pricingRules: {
          where: {
            method: "MANSA_INTERNAL_TRANSFER",
            status: "ACTIVE",
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          },
        },
      },
      take: 2,
    });
    if (contexts.length !== 1 || contexts[0] === undefined)
      throw new ConflictException("Tontine pricing is not transactionally available");
    const context = contexts[0];
    const capability = context.methodCapabilities[0];
    const rule = context.pricingRules[0];
    const binding = context.transferPricingLedgerBinding;
    if (
      context.methodCapabilities.length !== 1 ||
      capability === undefined ||
      !capability.enabled ||
      !capability.countryReady ||
      !capability.legalReady ||
      !capability.complianceReady ||
      !capability.riskReady ||
      !capability.pricingReady ||
      !capability.providerReady ||
      context.pricingRules.length !== 1 ||
      rule === undefined ||
      binding === null
    )
      throw new ConflictException("Tontine pricing is not transactionally available");
    let feeAmount = rule.fixedFeeAmount + (amount * BigInt(rule.variableFeeBps)) / 10_000n;
    if (rule.minimumFeeAmount !== null && feeAmount < rule.minimumFeeAmount)
      feeAmount = rule.minimumFeeAmount;
    if (rule.maximumFeeAmount !== null && feeAmount > rule.maximumFeeAmount)
      feeAmount = rule.maximumFeeAmount;
    const taxAmount = (feeAmount * BigInt(rule.taxBps)) / 10_000n;
    const commissionAmount =
      (feeAmount *
        BigInt(rule.mansaCommissionBps + rule.merchantCommissionBps + rule.partnerCommissionBps)) /
      10_000n;
    if (
      commissionAmount > feeAmount ||
      (taxAmount > 0n && binding.taxLedgerAccountId === null) ||
      (commissionAmount > 0n && binding.commissionLedgerAccountId === null)
    )
      throw new ConflictException("Tontine pricing ledger configuration is incomplete");
    return {
      feeAmount,
      taxAmount,
      commissionAmount,
      feeRevenueLedgerAccountId: binding.feeRevenueLedgerAccountId,
      taxLedgerAccountId: binding.taxLedgerAccountId,
      commissionLedgerAccountId: binding.commissionLedgerAccountId,
    };
  }
  async invite(userId: string, tontineReference: string, input: InviteTontineMemberInput) {
    const expiresAt = new Date(input.expiresAt);
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date())
      throw new BadRequestException("Invitation must expire in the future");
    return this.withSerializableRetry(async (database) => {
      const [tontine, recipient] = await Promise.all([
        database.tontine.findFirst({
          where: { publicReference: tontineReference, creatorUserId: userId },
          select: {
            id: true,
            status: true,
            publicReference: true,
            countryCode: true,
            environment: true,
          },
        }),
        database.user.findFirst({
          where: { profile: { mansaIdentifier: input.recipientHandle } },
          select: { id: true },
        }),
      ]);
      if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
      if (recipient === null || recipient.id === userId)
        throw new BadRequestException("Recipient is invalid");
      if (
        ![
          "DRAFT",
          "PENDING_CONFIGURATION",
          "PENDING_VERIFICATION",
          "PENDING_MEMBERS",
          "READY_TO_START",
        ].includes(tontine.status)
      )
        throw new ConflictException(
          "New invitations require the replacement workflow after activation",
        );
      const member = await database.tontineMember.findUnique({
        where: { tontineId_userId: { tontineId: tontine.id, userId: recipient.id } },
        select: { id: true, status: true, termsAcceptedAt: true, joinedAt: true },
      });
      const existing = await database.tontineInvitation.findUnique({
        where: {
          tontineId_recipientUserId: { tontineId: tontine.id, recipientUserId: recipient.id },
        },
        select: { publicReference: true, status: true, expiresAt: true },
      });
      const expiredInviteOnly =
        member?.status === "REMOVED" &&
        member.termsAcceptedAt === null &&
        member.joinedAt === null &&
        (existing?.status === "EXPIRED" || existing?.status === "REVOKED");
      if (member !== null && member.status !== "INVITED" && !expiredInviteOnly)
        throw new ConflictException("Existing membership cannot be reset by an invitation");
      if (existing?.status === "ACCEPTED")
        throw new ConflictException("Member has already accepted this tontine");
      if (existing?.status === "PENDING" && existing.expiresAt > new Date()) return existing;
      if (expiresAt <= new Date())
        throw new BadRequestException("Invitation must expire in the future");
      if (expiredInviteOnly) {
        const reopened = await database.tontineMember.updateMany({
          where: {
            id: member.id,
            status: "REMOVED",
            termsAcceptedAt: null,
            joinedAt: null,
            receivedTurnAt: null,
            exitAt: null,
            contributions: { none: {} },
            beneficiaryRounds: { none: {} },
            participationShareHoldings: { none: {} },
            exitRequests: { none: {} },
            incidents: { none: {} },
          },
          data: { status: "INVITED" },
        });
        if (reopened.count !== 1)
          throw new ConflictException("Existing membership cannot be reset by an invitation");
      }
      if (member === null)
        await database.tontineMember.create({
          data: { tontineId: tontine.id, userId: recipient.id, status: "INVITED" },
        });
      const invitation = await database.tontineInvitation.upsert({
        where: {
          tontineId_recipientUserId: { tontineId: tontine.id, recipientUserId: recipient.id },
        },
        create: {
          publicReference: `tni_${randomUUID().replaceAll("-", "")}`,
          tontineId: tontine.id,
          invitedByUserId: userId,
          recipientUserId: recipient.id,
          expiresAt,
        },
        update: {
          publicReference: `tni_${randomUUID().replaceAll("-", "")}`,
          status: "PENDING",
          expiresAt,
          revokedAt: null,
          acceptedAt: null,
          invitedByUserId: userId,
        },
        select: { publicReference: true, status: true, expiresAt: true },
      });
      await this.notifications.createWithClient(
        database,
        {
          recipientUserId: recipient.id,
          type: "tontine.invitation.received",
          category: "INFORMATION",
          priority: "HIGH",
          sensitivity: "PRIVATE",
          title: "Invitation à une tontine",
          body: "Vous avez reçu une invitation à rejoindre une tontine Mansa.",
          locale: "fr-FR",
          countryCode: tontine.countryCode,
          environment: tontine.environment,
          idempotencyKey: `tontine-invitation-${invitation.publicReference}`,
          source: "tontine-service",
          businessReference: tontine.publicReference,
          correlationId: invitation.publicReference,
        },
        userId,
      );
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.member.invited",
          details: { invitationReference: invitation.publicReference },
        },
      });
      return invitation;
    });
  }
  async sentInvitations(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: { publicReference: tontineReference, creatorUserId: userId },
      select: { id: true },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine invitations are unavailable");
    return this.prisma.tontineInvitation.findMany({
      where: { tontineId: tontine.id, status: "PENDING", expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: {
        publicReference: true,
        expiresAt: true,
        createdAt: true,
        recipient: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
      },
    });
  }
  async acceptInvitation(userId: string, invitationReference: string) {
    const invitation = await this.prisma.tontineInvitation.findFirst({
      where: { publicReference: invitationReference, recipientUserId: userId },
      select: { id: true, tontineId: true, status: true, expiresAt: true, acceptedAt: true },
    });
    if (invitation === null) throw new UnauthorizedException("Invitation is unavailable");
    if (invitation.status === "ACCEPTED" && invitation.acceptedAt !== null)
      return {
        publicReference: invitationReference,
        status: "ACCEPTED" as const,
        acceptedAt: invitation.acceptedAt,
      };
    if (invitation.status !== "PENDING")
      throw new ConflictException("Invitation is no longer pending");
    if (invitation.expiresAt <= new Date()) {
      await this.prisma.$transaction(async (database) => {
        const expired = await database.tontineInvitation.updateMany({
          where: { id: invitation.id, status: "PENDING", expiresAt: { lte: new Date() } },
          data: { status: "EXPIRED" },
        });
        if (expired.count !== 1) return;
        await database.tontineMember.updateMany({
          where: { tontineId: invitation.tontineId, userId, status: "INVITED" },
          data: { status: "REMOVED" },
        });
        await database.tontineAudit.create({
          data: {
            tontineId: invitation.tontineId,
            action: "tontine.invitation.expired",
            details: { invitationReference },
          },
        });
      });
      throw new ConflictException("Invitation has expired");
    }
    return this.withSerializableRetry(async (database) => {
      const acceptedAt = new Date();
      const accepted = await database.tontineInvitation.updateMany({
        where: { id: invitation.id, status: "PENDING", expiresAt: { gt: acceptedAt } },
        data: { status: "ACCEPTED", acceptedAt },
      });
      if (accepted.count !== 1)
        throw new ConflictException("Invitation is no longer pending or has expired");
      const member = await database.tontineMember.updateMany({
        where: {
          tontineId: invitation.tontineId,
          userId,
          status: "INVITED",
          tontine: {
            status: {
              in: [
                "DRAFT",
                "PENDING_CONFIGURATION",
                "PENDING_VERIFICATION",
                "PENDING_MEMBERS",
                "READY_TO_START",
              ],
            },
          },
        },
        data: { status: "PENDING_KYC", joinedAt: acceptedAt },
      });
      if (member.count !== 1)
        throw new ConflictException("Membership cannot be changed by this invitation");
      await database.tontineAudit.create({
        data: {
          tontineId: invitation.tontineId,
          actorUserId: userId,
          action: "tontine.invitation.accepted",
          details: { invitationReference },
        },
      });
      return { publicReference: invitationReference, status: "ACCEPTED" as const, acceptedAt };
    });
  }
  async revokeInvitation(userId: string, tontineReference: string, invitationReference: string) {
    return this.prisma.$transaction(async (database) => {
      const invitation = await database.tontineInvitation.findFirst({
        where: {
          publicReference: invitationReference,
          status: "PENDING",
          tontine: { publicReference: tontineReference, creatorUserId: userId },
        },
        select: {
          id: true,
          recipientUserId: true,
          tontineId: true,
          tontine: {
            select: { id: true, publicReference: true, countryCode: true, environment: true },
          },
        },
      });
      if (invitation === null)
        throw new UnauthorizedException("Invitation revocation is unavailable");
      const revokedAt = new Date();
      const result = await database.tontineInvitation.updateMany({
        where: { id: invitation.id, status: "PENDING" },
        data: { status: "REVOKED", revokedAt },
      });
      if (result.count !== 1) throw new ConflictException("Invitation is no longer pending");
      await database.tontineMember.updateMany({
        where: {
          tontineId: invitation.tontineId,
          userId: invitation.recipientUserId,
          status: "INVITED",
        },
        data: { status: "REMOVED" },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: invitation.tontine.id,
          actorUserId: userId,
          action: "tontine.invitation.revoked",
          details: { invitationReference },
        },
      });
      await this.notifications.createWithClient(
        database,
        {
          recipientUserId: invitation.recipientUserId,
          type: "tontine.invitation.revoked",
          category: "INFORMATION",
          priority: "NORMAL",
          sensitivity: "PRIVATE",
          title: "Invitation retirée",
          body: "Une invitation à rejoindre une tontine Mansa a été retirée avant acceptation.",
          locale: "fr-FR",
          countryCode: invitation.tontine.countryCode,
          environment: invitation.tontine.environment,
          idempotencyKey: `tontine-invitation-revoked-${invitationReference}`,
          source: "tontine-service",
          businessReference: invitation.tontine.publicReference,
        },
        userId,
      );
      return { publicReference: invitationReference, status: "REVOKED", revokedAt };
    });
  }
  async acceptMembershipTerms(userId: string, tontineReference: string, termsVersion: string) {
    return this.withSerializableRetry(async (database) => {
      const member = await database.tontineMember.findFirst({
        where: { userId, tontine: { publicReference: tontineReference } },
        select: {
          id: true,
          status: true,
          termsVersionAccepted: true,
          termsAcceptedAt: true,
          tontine: { select: { id: true, status: true, termsVersion: true } },
        },
      });
      if (member === null) throw new UnauthorizedException("Tontine membership is unavailable");
      if (termsVersion !== member.tontine.termsVersion)
        throw new ConflictException("Tontine terms version does not match");
      if (
        member.termsVersionAccepted === termsVersion &&
        member.termsAcceptedAt !== null &&
        (member.status === "PENDING_KYC" ||
          member.status === "PENDING_APPROVAL" ||
          member.status === "ACTIVE")
      )
        return {
          status: member.status,
          termsVersionAccepted: member.termsVersionAccepted,
          termsAcceptedAt: member.termsAcceptedAt,
        };
      if (member.status !== "PENDING_ACCEPTANCE" && member.status !== "PENDING_KYC")
        throw new ConflictException(
          "Tontine terms cannot be accepted from the current membership state",
        );
      if (
        ![
          "DRAFT",
          "PENDING_CONFIGURATION",
          "PENDING_VERIFICATION",
          "PENDING_MEMBERS",
          "READY_TO_START",
        ].includes(member.tontine.status)
      )
        throw new ConflictException("Tontine membership terms are frozen after activation");
      const now = new Date();
      const claimed = await database.tontineMember.updateMany({
        where: {
          id: member.id,
          status: { in: ["PENDING_ACCEPTANCE", "PENDING_KYC"] },
          tontine: {
            termsVersion,
            status: {
              in: [
                "DRAFT",
                "PENDING_CONFIGURATION",
                "PENDING_VERIFICATION",
                "PENDING_MEMBERS",
                "READY_TO_START",
              ],
            },
          },
        },
        data: { status: "PENDING_KYC", termsVersionAccepted: termsVersion, termsAcceptedAt: now },
      });
      if (claimed.count !== 1)
        throw new ConflictException("Tontine membership changed before terms acceptance");
      await database.tontineAudit.create({
        data: {
          tontineId: member.tontine.id,
          actorUserId: userId,
          action: "tontine.member.terms_accepted",
          details: { termsVersion },
        },
      });
      return { status: "PENDING_KYC", termsVersionAccepted: termsVersion, termsAcceptedAt: now };
    });
  }
  async membershipTerms(userId: string, tontineReference: string) {
    const membership = await this.prisma.tontineMember.findFirst({
      where: { userId, tontine: { publicReference: tontineReference } },
      select: {
        termsVersionAccepted: true,
        termsAcceptedAt: true,
        tontine: {
          select: {
            publicReference: true,
            name: true,
            termsVersion: true,
            contributionAmount: true,
            currencyCode: true,
            frequency: true,
            startDate: true,
            rotationMethod: true,
            sharePolicy: true,
            deathPolicy: true,
            governancePolicy: true,
            ruleVersions: {
              orderBy: { version: "desc" },
              take: 1,
              select: {
                version: true,
                effectiveAt: true,
                frequencyRule: true,
                gracePeriodMinutes: true,
                latePolicyRef: true,
                replacementPolicyRef: true,
                payoutPolicyRef: true,
                policySnapshot: true,
              },
            },
          },
        },
      },
    });
    if (membership === null) throw new UnauthorizedException("Tontine terms are unavailable");
    const rule = membership.tontine.ruleVersions[0] ?? null;
    return {
      tontineReference: membership.tontine.publicReference,
      name: membership.tontine.name,
      termsVersion: membership.tontine.termsVersion,
      contribution: {
        amount: membership.tontine.contributionAmount,
        currencyCode: membership.tontine.currencyCode,
        frequency: membership.tontine.frequency,
      },
      startDate: membership.tontine.startDate,
      rotationMethod: membership.tontine.rotationMethod,
      policies: {
        share: membership.tontine.sharePolicy,
        death: membership.tontine.deathPolicy,
        governance: membership.tontine.governancePolicy,
      },
      activeRule:
        rule === null
          ? null
          : {
              version: rule.version,
              effectiveAt: rule.effectiveAt,
              frequencyRule: rule.frequencyRule,
              gracePeriodMinutes: rule.gracePeriodMinutes,
              latePolicyRef: rule.latePolicyRef,
              replacementPolicyRef: rule.replacementPolicyRef,
              payoutPolicyRef: rule.payoutPolicyRef,
              policySnapshot: rule.policySnapshot,
            },
      acceptance: {
        acceptedVersion: membership.termsVersionAccepted,
        acceptedAt: membership.termsAcceptedAt,
        current: membership.termsVersionAccepted === membership.tontine.termsVersion,
      },
    };
  }
  async openDispute(userId: string, tontineReference: string, input: CreateTontineDisputeInput) {
    if (!disputeTypes.has(input.type))
      throw new BadRequestException("Tontine dispute type is invalid");
    const membership = await this.prisma.tontineMember.findFirst({
      where: {
        userId,
        status: { notIn: ["INVITED", "REMOVED"] },
        tontine: { publicReference: tontineReference },
      },
      select: {
        tontine: {
          select: { id: true, creatorUserId: true, countryCode: true, environment: true },
        },
      },
    });
    if (membership === null) throw new UnauthorizedException("Tontine dispute is unavailable");
    return this.prisma.$transaction(async (database) => {
      const dispute = await database.tontineDispute.create({
        data: {
          publicReference: `tndsp_${randomUUID().replaceAll("-", "")}`,
          tontineId: membership.tontine.id,
          openedByUserId: userId,
          type: input.type as never,
          ...(input.subjectReference === undefined
            ? {}
            : { subjectReference: input.subjectReference.trim() }),
          reason: input.reason.trim(),
        },
        select: {
          publicReference: true,
          type: true,
          status: true,
          subjectReference: true,
          openedAt: true,
        },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: membership.tontine.id,
          actorUserId: userId,
          action: "tontine.dispute.opened",
          details: {
            disputeReference: dispute.publicReference,
            type: dispute.type,
            subjectReference: dispute.subjectReference,
          },
        },
      });
      if (membership.tontine.creatorUserId !== userId)
        await this.notifications.createWithClient(
          database,
          {
            recipientUserId: membership.tontine.creatorUserId,
            type: "tontine.dispute.opened",
            category: "COMPLIANCE",
            priority: "HIGH",
            sensitivity: "PRIVATE",
            title: "Litige Tontine ouvert",
            body: "Un litige a été ouvert. Les écritures historiques restent inchangées pendant son traitement.",
            locale: "fr-FR",
            countryCode: membership.tontine.countryCode,
            environment: membership.tontine.environment,
            idempotencyKey: `tontine-dispute-opened-${dispute.publicReference}`,
            source: "tontine-service",
            businessReference: dispute.publicReference,
          },
          userId,
        );
      return dispute;
    });
  }
  async reportMemberIncident(
    userId: string,
    tontineReference: string,
    memberHandle: string,
    type: "DEATH" | "INCAPACITY",
    reason: string,
  ) {
    return this.prisma.$transaction(async (database) => {
      const tontine = await database.tontine.findFirst({
        where: {
          publicReference: tontineReference,
          members: { some: { userId, status: { notIn: ["INVITED", "REMOVED"] } } },
        },
        select: {
          id: true,
          creatorUserId: true,
          deathPolicy: true,
          members: {
            where: {
              status: { not: "REMOVED" },
              user: { profile: { mansaIdentifier: memberHandle } },
            },
            select: { id: true, userId: true },
          },
        },
      });
      if (tontine?.members.length !== 1)
        throw new UnauthorizedException("Tontine member incident is unavailable");
      const member = tontine.members.at(0);
      if (member === undefined)
        throw new UnauthorizedException("Tontine member incident is unavailable");
      const incident = await database.tontineMemberIncident.create({
        data: {
          publicReference: `tni_${randomUUID().replaceAll("-", "")}`,
          tontineId: tontine.id,
          memberId: member.id,
          reportedByUserId: userId,
          type,
          reason: reason.trim(),
          policySnapshot: tontine.deathPolicy ?? {},
        },
        select: { publicReference: true, type: true, status: true, reportedAt: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.member_incident.reported",
          details: {
            incidentReference: incident.publicReference,
            memberUserId: member.userId,
            type,
            outcome: "NO_AUTOMATIC_PAYOUT_OR_MEMBERSHIP_CHANGE",
          },
        },
      });
      return incident;
    });
  }
  async listMemberIncidents(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        members: { some: { userId, status: { not: "REMOVED" } } },
      },
      select: { id: true, creatorUserId: true },
    });
    if (tontine === null)
      throw new UnauthorizedException("Tontine member incidents are unavailable");
    return this.prisma.tontineMemberIncident.findMany({
      where: {
        tontineId: tontine.id,
        OR: [
          { reportedByUserId: userId },
          { member: { userId } },
          ...(tontine.creatorUserId === userId ? [{}] : []),
        ],
      },
      orderBy: { reportedAt: "desc" },
      select: {
        publicReference: true,
        type: true,
        status: true,
        reason: true,
        policySnapshot: true,
        reportedAt: true,
        member: {
          select: {
            user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
          },
        },
      },
    });
  }
  async attachMemberIncidentEvidence(
    userId: string,
    tontineReference: string,
    incidentReference: string,
    secureDocumentReference: string,
    description?: string,
  ) {
    if (!/^tnid_[a-f0-9]{32}$/.test(secureDocumentReference))
      throw new BadRequestException("A registered Tontine evidence document is required");
    const normalizedDescription = description?.trim() ?? null;
    if (
      normalizedDescription !== null &&
      (normalizedDescription.length === 0 || normalizedDescription.length > 1000)
    )
      throw new BadRequestException("Invalid evidence description");
    return this.withSerializableRetry(async (database) => {
      const incident = await database.tontineMemberIncident.findFirst({
        where: {
          publicReference: incidentReference,
          tontine: { publicReference: tontineReference },
        },
        select: incidentEvidenceSelect,
      });
      assertIncidentEvidenceAccess(incident, userId);
      const document = await database.tontineIncidentDocument.findFirst({
        where: {
          publicReference: secureDocumentReference,
          incidentId: incident.id,
          uploadedByUserId: userId,
          status: { in: ["UPLOADED", "ATTACHED"] },
          confirmedAt: { not: null },
        },
        select: { id: true, status: true },
      });
      if (document === null)
        throw new UnauthorizedException("Verified incident evidence document is unavailable");
      const existing = await database.tontineMemberIncidentEvidence.findUnique({
        where: {
          incidentId_secureDocumentReference: { incidentId: incident.id, secureDocumentReference },
        },
        select: {
          publicReference: true,
          secureDocumentReference: true,
          description: true,
          submittedAt: true,
          submittedByUserId: true,
        },
      });
      if (existing !== null) {
        if (existing.submittedByUserId !== userId || existing.description !== normalizedDescription)
          throw new ConflictException(
            "Incident evidence was already attached with different details",
          );
        return {
          publicReference: existing.publicReference,
          secureDocumentReference: existing.secureDocumentReference,
          description: existing.description,
          submittedAt: existing.submittedAt,
        };
      }
      const claimed = await database.tontineIncidentDocument.updateMany({
        where: {
          id: document.id,
          incidentId: incident.id,
          uploadedByUserId: userId,
          status: "UPLOADED",
          confirmedAt: { not: null },
        },
        data: { status: "ATTACHED" },
      });
      if (claimed.count !== 1)
        throw new ConflictException("Incident evidence document changed concurrently");
      const evidence = await database.tontineMemberIncidentEvidence.create({
        data: {
          publicReference: `tnie_${randomUUID().replaceAll("-", "")}`,
          incidentId: incident.id,
          submittedByUserId: userId,
          documentId: document.id,
          secureDocumentReference,
          description: normalizedDescription,
        },
        select: {
          publicReference: true,
          secureDocumentReference: true,
          description: true,
          submittedAt: true,
        },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: incident.tontineId,
          actorUserId: userId,
          action: "tontine.member_incident.evidence_attached",
          details: {
            incidentReference,
            evidenceReference: evidence.publicReference,
            secureDocumentReference,
          },
        },
      });
      return evidence;
    });
  }
  async listMemberIncidentsForReview(input: {
    environment: string;
    countryCode?: string;
    status?: "REPORTED" | "EVIDENCE_REQUIRED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "CLOSED";
    cursor?: string;
  }) {
    if (
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(input.environment) ||
      (input.countryCode !== undefined && !/^[A-Z]{2}$/.test(input.countryCode)) ||
      (input.status !== undefined &&
        ![
          "REPORTED",
          "EVIDENCE_REQUIRED",
          "UNDER_REVIEW",
          "APPROVED",
          "REJECTED",
          "CLOSED",
        ].includes(input.status)) ||
      (input.cursor !== undefined && !/^tni_[a-f0-9]{32}$/.test(input.cursor))
    )
      throw new BadRequestException("Invalid Tontine incident queue filter");
    const tontine = {
      environment: input.environment,
      ...(input.countryCode === undefined ? {} : { countryCode: input.countryCode }),
    };
    const anchor =
      input.cursor === undefined
        ? null
        : await this.prisma.tontineMemberIncident.findFirst({
            where: { publicReference: input.cursor, tontine },
            select: { id: true, reportedAt: true },
          });
    if (input.cursor !== undefined && anchor === null)
      throw new BadRequestException("Invalid Tontine incident queue cursor");
    const records = await this.prisma.tontineMemberIncident.findMany({
      where: {
        tontine,
        status: input.status ?? { in: ["REPORTED", "EVIDENCE_REQUIRED", "UNDER_REVIEW"] },
        ...(anchor === null
          ? {}
          : {
              OR: [
                { reportedAt: { gt: anchor.reportedAt } },
                { reportedAt: anchor.reportedAt, id: { gt: anchor.id } },
              ],
            }),
      },
      orderBy: [{ reportedAt: "asc" }, { id: "asc" }],
      take: 51,
      select: {
        publicReference: true,
        type: true,
        status: true,
        reportedAt: true,
        tontine: {
          select: { publicReference: true, name: true, countryCode: true, environment: true },
        },
        _count: { select: { evidence: true } },
      },
    });
    const items = records.slice(0, 50);
    return {
      items,
      nextCursor: records.length > 50 ? (items.at(-1)?.publicReference ?? null) : null,
    };
  }
  async memberIncidentForReview(tontineReference: string, incidentReference: string) {
    const incident = await this.prisma.tontineMemberIncident.findFirst({
      where: { publicReference: incidentReference, tontine: { publicReference: tontineReference } },
      select: {
        publicReference: true,
        type: true,
        status: true,
        reason: true,
        policySnapshot: true,
        reportedAt: true,
        member: {
          select: {
            user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
          },
        },
      },
    });
    if (incident === null)
      throw new UnauthorizedException("Tontine member incident is unavailable");
    return incident;
  }
  async listMemberIncidentEvidence(
    userId: string,
    tontineReference: string,
    incidentReference: string,
  ) {
    const incident = await this.prisma.tontineMemberIncident.findFirst({
      where: { publicReference: incidentReference, tontine: { publicReference: tontineReference } },
      select: {
        id: true,
        reportedByUserId: true,
        tontine: { select: { creatorUserId: true } },
        member: { select: { userId: true } },
      },
    });
    if (
      incident === null ||
      (userId !== incident.reportedByUserId &&
        userId !== incident.member.userId &&
        userId !== incident.tontine.creatorUserId)
    )
      throw new UnauthorizedException("Tontine member incident evidence is unavailable");
    return this.prisma.tontineMemberIncidentEvidence.findMany({
      where: { incidentId: incident.id },
      orderBy: { submittedAt: "asc" },
      select: {
        publicReference: true,
        secureDocumentReference: true,
        description: true,
        submittedAt: true,
      },
    });
  }
  async listMemberIncidentEvidenceForReview(tontineReference: string, incidentReference: string) {
    const incident = await this.prisma.tontineMemberIncident.findFirst({
      where: { publicReference: incidentReference, tontine: { publicReference: tontineReference } },
      select: { id: true },
    });
    if (incident === null)
      throw new UnauthorizedException("Tontine member incident evidence is unavailable");
    return this.prisma.tontineMemberIncidentEvidence.findMany({
      where: { incidentId: incident.id },
      orderBy: { submittedAt: "asc" },
      select: {
        publicReference: true,
        secureDocumentReference: true,
        description: true,
        submittedAt: true,
        submittedBy: {
          select: { profile: { select: { firstName: true, mansaIdentifier: true } } },
        },
      },
    });
  }
  async transitionMemberIncident(
    userId: string,
    tontineReference: string,
    incidentReference: string,
    action: TontineMemberIncidentTransition,
    note?: string,
  ) {
    const transitions: Record<TontineMemberIncidentTransition, { from: string[]; to: string }> = {
      REQUEST_EVIDENCE: { from: ["REPORTED"], to: "EVIDENCE_REQUIRED" },
      BEGIN_REVIEW: { from: ["REPORTED", "EVIDENCE_REQUIRED"], to: "UNDER_REVIEW" },
      APPROVE: { from: ["UNDER_REVIEW"], to: "APPROVED" },
      REJECT: { from: ["UNDER_REVIEW"], to: "REJECTED" },
      CLOSE: { from: ["APPROVED", "REJECTED"], to: "CLOSED" },
    };
    const transition = transitions[action];
    const normalizedNote = note?.trim();
    if (!Object.hasOwn(transitions, action))
      throw new BadRequestException("Invalid incident review action");
    if (normalizedNote !== undefined && (normalizedNote.length < 3 || normalizedNote.length > 1000))
      throw new BadRequestException("Invalid incident decision note");
    if (
      (action === "APPROVE" || action === "REJECT") &&
      (normalizedNote === undefined || normalizedNote.length < 3)
    )
      throw new BadRequestException("An incident decision note is required");
    return this.withSerializableRetry(async (database) => {
      const incident = await database.tontineMemberIncident.findFirst({
        where: {
          publicReference: incidentReference,
          tontine: { publicReference: tontineReference },
        },
        select: {
          id: true,
          tontineId: true,
          status: true,
          policySnapshot: true,
          member: { select: { userId: true } },
        },
      });
      if (incident === null || !transition.from.includes(incident.status))
        throw new ConflictException(
          "Tontine member incident cannot transition from its current status",
        );
      if (
        action === "APPROVE" &&
        (await database.tontineMemberIncidentEvidence.count({
          where: {
            incidentId: incident.id,
            document: {
              is: { incidentId: incident.id, status: "ATTACHED", confirmedAt: { not: null } },
            },
          },
        })) === 0
      )
        throw new ConflictException(
          "Tontine member incident requires verified attached evidence before approval",
        );
      const updated = await database.tontineMemberIncident.updateMany({
        where: { id: incident.id, status: incident.status as never },
        data: { status: transition.to as never },
      });
      if (updated.count !== 1)
        throw new ConflictException("Tontine member incident changed concurrently");
      const policy = incident.policySnapshot as TontineDeathPolicy;
      const nextAction =
        action === "APPROVE"
          ? {
              policy: policy.policy ?? "FAMILY_PROTECTION",
              contributionAfterDeath: policy.contributionAfterDeath ?? "WAIVE",
              execution: "REQUIRES_SEPARATE_SUCCESSION_OR_REPLACEMENT_WORKFLOW",
              automaticPayment: false,
            }
          : null;
      await database.tontineAudit.create({
        data: {
          tontineId: incident.tontineId,
          actorUserId: userId,
          action: "tontine.member_incident.transition",
          details: {
            incidentReference,
            action,
            from: incident.status,
            to: transition.to,
            ...(normalizedNote === undefined ? {} : { note: normalizedNote }),
            nextAction,
          },
        },
      });
      return { publicReference: incidentReference, status: transition.to, nextAction };
    });
  }
  async listDisputes(userId: string, tontineReference: string) {
    const membership = await this.prisma.tontineMember.findFirst({
      where: {
        userId,
        status: { notIn: ["INVITED", "REMOVED"] },
        tontine: { publicReference: tontineReference },
      },
      select: { tontine: { select: { id: true, creatorUserId: true } } },
    });
    if (membership === null) throw new UnauthorizedException("Tontine dispute list is unavailable");
    return this.prisma.tontineDispute.findMany({
      where: {
        tontineId: membership.tontine.id,
        ...(membership.tontine.creatorUserId === userId ? {} : { openedByUserId: userId }),
      },
      orderBy: { openedAt: "desc" },
      select: {
        publicReference: true,
        type: true,
        status: true,
        subjectReference: true,
        reason: true,
        openedAt: true,
        resolvedAt: true,
        openedBy: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
      },
    });
  }
  async listDisputesForReview(input: {
    environment: string;
    countryCode?: string;
    status?:
      | "OPEN"
      | "TRIAGED"
      | "EVIDENCE_REQUESTED"
      | "UNDER_REVIEW"
      | "RESOLVED"
      | "APPEAL_ALLOWED"
      | "FINAL";
    search?: string;
    cursor?: string;
  }) {
    if (
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(input.environment) ||
      (input.countryCode !== undefined && !/^[A-Z]{2}$/.test(input.countryCode)) ||
      (input.status !== undefined &&
        ![
          "OPEN",
          "TRIAGED",
          "EVIDENCE_REQUESTED",
          "UNDER_REVIEW",
          "RESOLVED",
          "APPEAL_ALLOWED",
          "FINAL",
        ].includes(input.status)) ||
      (input.cursor !== undefined && !/^tndsp_[a-f0-9]{32}$/.test(input.cursor)) ||
      (input.search !== undefined && (input.search.trim().length < 1 || input.search.length > 120))
    )
      throw new BadRequestException("Invalid dispute queue filter");
    const tontine = {
      environment: input.environment,
      ...(input.countryCode ? { countryCode: input.countryCode } : {}),
    };
    const anchor =
      input.cursor === undefined
        ? null
        : await this.prisma.tontineDispute.findFirst({
            where: { publicReference: input.cursor, tontine },
            select: { id: true, openedAt: true },
          });
    if (input.cursor !== undefined && anchor === null)
      throw new BadRequestException("Invalid dispute queue cursor");
    const records = await this.prisma.tontineDispute.findMany({
      where: {
        tontine,
        status: input.status ?? { not: "FINAL" },
        AND: [
          ...(anchor === null
            ? []
            : [
                {
                  OR: [
                    { openedAt: { gt: anchor.openedAt } },
                    { openedAt: anchor.openedAt, id: { gt: anchor.id } },
                  ],
                },
              ]),
          ...(input.search === undefined
            ? []
            : [
                {
                  OR: [
                    {
                      publicReference: {
                        contains: input.search.trim(),
                        mode: "insensitive" as const,
                      },
                    },
                    {
                      tontine: {
                        name: { contains: input.search.trim(), mode: "insensitive" as const },
                      },
                    },
                    {
                      tontine: {
                        publicReference: {
                          contains: input.search.trim(),
                          mode: "insensitive" as const,
                        },
                      },
                    },
                  ],
                },
              ]),
        ],
      },
      orderBy: [{ openedAt: "asc" }, { id: "asc" }],
      take: 51,
      select: {
        publicReference: true,
        type: true,
        status: true,
        openedAt: true,
        tontine: {
          select: { publicReference: true, name: true, countryCode: true, environment: true },
        },
      },
    });
    const items = records.slice(0, 50);
    return {
      items,
      nextCursor: records.length > 50 ? (items.at(-1)?.publicReference ?? null) : null,
    };
  }
  async disputeForReview(tontineReference: string, disputeReference: string) {
    const dispute = await this.prisma.tontineDispute.findFirst({
      where: { publicReference: disputeReference, tontine: { publicReference: tontineReference } },
      select: {
        publicReference: true,
        type: true,
        status: true,
        subjectReference: true,
        reason: true,
        openedAt: true,
        resolvedAt: true,
      },
    });
    if (dispute === null) throw new UnauthorizedException("Tontine dispute is unavailable");
    return dispute;
  }
  async transitionDispute(
    actorUserId: string,
    tontineReference: string,
    disputeReference: string,
    action: TontineDisputeTransition,
    note?: string,
  ) {
    const transitions = {
      TRIAGE: { from: ["OPEN"], to: "TRIAGED" },
      REQUEST_EVIDENCE: { from: ["TRIAGED"], to: "EVIDENCE_REQUESTED" },
      BEGIN_REVIEW: { from: ["TRIAGED", "EVIDENCE_REQUESTED"], to: "UNDER_REVIEW" },
      RESOLVE: { from: ["UNDER_REVIEW"], to: "RESOLVED" },
      ALLOW_APPEAL: { from: ["RESOLVED"], to: "APPEAL_ALLOWED" },
      FINALIZE: { from: ["RESOLVED", "APPEAL_ALLOWED"], to: "FINAL" },
    } as const;
    const transition = transitions[action];
    const normalizedNote = note?.trim();
    if (!Object.hasOwn(transitions, action))
      throw new BadRequestException("Invalid dispute review action");
    if (normalizedNote !== undefined && (normalizedNote.length < 3 || normalizedNote.length > 1000))
      throw new BadRequestException("Invalid dispute decision note");
    if (
      (action === "RESOLVE" || action === "FINALIZE") &&
      (normalizedNote === undefined || normalizedNote.length < 3)
    ) {
      throw new BadRequestException("A resolution note is required");
    }
    return this.withSerializableRetry(async (database) => {
      const dispute = await database.tontineDispute.findFirst({
        where: {
          publicReference: disputeReference,
          tontine: { publicReference: tontineReference },
        },
        select: {
          id: true,
          tontineId: true,
          publicReference: true,
          status: true,
          openedByUserId: true,
          tontine: { select: { countryCode: true, environment: true } },
        },
      });
      if (dispute === null) throw new UnauthorizedException("Tontine dispute is unavailable");
      if (!(transition.from as readonly string[]).includes(dispute.status))
        throw new ConflictException("Tontine dispute transition is no longer available");
      const resolvedAt = action === "RESOLVE" ? new Date() : undefined;
      const updated = await database.tontineDispute.updateMany({
        where: { id: dispute.id, status: dispute.status },
        data: { status: transition.to, ...(resolvedAt === undefined ? {} : { resolvedAt }) },
      });
      if (updated.count !== 1)
        throw new ConflictException("Tontine dispute transition is no longer available");
      await database.tontineAudit.create({
        data: {
          tontineId: dispute.tontineId,
          actorUserId,
          action: `tontine.dispute.${action.toLowerCase()}`,
          details: {
            disputeReference: dispute.publicReference,
            from: dispute.status,
            to: transition.to,
            ...(normalizedNote === undefined ? {} : { note: normalizedNote }),
          },
        },
      });
      await this.notifications.createWithClient(
        database,
        {
          recipientUserId: dispute.openedByUserId,
          type: `tontine.dispute.${action.toLowerCase()}`,
          category: "COMPLIANCE",
          priority: action === "RESOLVE" || action === "ALLOW_APPEAL" ? "HIGH" : "NORMAL",
          sensitivity: "PRIVATE",
          title:
            action === "REQUEST_EVIDENCE"
              ? "Preuve requise pour votre litige"
              : action === "RESOLVE"
                ? "Litige Tontine résolu"
                : action === "ALLOW_APPEAL"
                  ? "Appel autorisé pour votre litige"
                  : "Mise à jour de votre litige Tontine",
          body:
            action === "REQUEST_EVIDENCE"
              ? "Des éléments de preuve sont requis pour poursuivre le traitement de votre litige."
              : "Le statut de votre litige Tontine a été mis à jour.",
          locale: "fr-FR",
          countryCode: dispute.tontine.countryCode,
          environment: dispute.tontine.environment,
          idempotencyKey: `tontine-dispute-${action.toLowerCase()}-${dispute.publicReference}`,
          source: "tontine-dispute-review",
          businessReference: dispute.publicReference,
        },
        actorUserId,
      );
      return {
        publicReference: dispute.publicReference,
        status: transition.to,
        ...(resolvedAt === undefined ? {} : { resolvedAt }),
      };
    });
  }
  async attachDisputeEvidence(
    userId: string,
    tontineReference: string,
    disputeReference: string,
    input: AttachTontineDisputeEvidenceInput,
  ) {
    return this.prisma.$transaction(async (database) => {
      const dispute = await database.tontineDispute.findFirst({
        where: {
          publicReference: disputeReference,
          openedByUserId: userId,
          status: { in: ["EVIDENCE_REQUESTED", "UNDER_REVIEW"] },
          tontine: { publicReference: tontineReference },
        },
        select: { id: true, tontineId: true, publicReference: true },
      });
      if (dispute === null)
        throw new UnauthorizedException("Tontine dispute evidence is unavailable");
      const document = await database.financialDocument.findFirst({
        where: { publicReference: input.financialDocumentReference, userId },
        select: { id: true, publicReference: true },
      });
      if (document === null)
        throw new UnauthorizedException("Financial document is unavailable for this evidence");
      const evidence = await database.tontineDisputeEvidence.create({
        data: {
          publicReference: `tndse_${randomUUID().replaceAll("-", "")}`,
          disputeId: dispute.id,
          submittedByUserId: userId,
          financialDocumentId: document.id,
          ...(input.description === undefined ? {} : { description: input.description.trim() }),
        },
        select: {
          publicReference: true,
          description: true,
          submittedAt: true,
          financialDocument: {
            select: { publicReference: true, documentType: true, status: true, issuedAt: true },
          },
        },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: dispute.tontineId,
          actorUserId: userId,
          action: "tontine.dispute.evidence_attached",
          details: {
            disputeReference: dispute.publicReference,
            evidenceReference: evidence.publicReference,
            financialDocumentReference: document.publicReference,
          },
        },
      });
      return evidence;
    });
  }
  async listDisputeEvidence(userId: string, tontineReference: string, disputeReference: string) {
    const dispute = await this.prisma.tontineDispute.findFirst({
      where: {
        publicReference: disputeReference,
        openedByUserId: userId,
        tontine: { publicReference: tontineReference },
      },
      select: { id: true },
    });
    if (dispute === null)
      throw new UnauthorizedException("Tontine dispute evidence is unavailable");
    return this.prisma.tontineDisputeEvidence.findMany({
      where: { disputeId: dispute.id },
      orderBy: { submittedAt: "asc" },
      select: {
        publicReference: true,
        description: true,
        submittedAt: true,
        financialDocument: {
          select: { publicReference: true, documentType: true, status: true, issuedAt: true },
        },
      },
    });
  }
  async listDisputeEvidenceForReview(tontineReference: string, disputeReference: string) {
    const dispute = await this.prisma.tontineDispute.findFirst({
      where: { publicReference: disputeReference, tontine: { publicReference: tontineReference } },
      select: { id: true },
    });
    if (dispute === null)
      throw new UnauthorizedException("Tontine dispute evidence is unavailable");
    return this.prisma.tontineDisputeEvidence.findMany({
      where: { disputeId: dispute.id },
      orderBy: { submittedAt: "asc" },
      select: {
        publicReference: true,
        description: true,
        submittedAt: true,
        submittedBy: {
          select: { profile: { select: { firstName: true, mansaIdentifier: true } } },
        },
        financialDocument: {
          select: { publicReference: true, documentType: true, status: true, issuedAt: true },
        },
      },
    });
  }
  async refreshMembershipKyc(userId: string, tontineReference: string) {
    return this.withSerializableRetry(async (database) => {
      const [member, profile] = await Promise.all([
        database.tontineMember.findFirst({
          where: { userId, tontine: { publicReference: tontineReference } },
          select: {
            id: true,
            status: true,
            kycLevelSnapshot: true,
            updatedAt: true,
            termsVersionAccepted: true,
            termsAcceptedAt: true,
            tontine: {
              select: {
                id: true,
                status: true,
                publicReference: true,
                countryCode: true,
                environment: true,
                termsVersion: true,
              },
            },
          },
        }),
        database.kycProfile.findUnique({
          where: { userId },
          select: { countryCode: true, level: true, status: true, expiresAt: true },
        }),
      ]);
      if (member === null) throw new UnauthorizedException("Tontine membership is unavailable");
      if (member.status !== "PENDING_KYC" && member.status !== "ACTIVE")
        throw new ConflictException("Membership cannot be activated from its current state");
      if (
        member.termsAcceptedAt === null ||
        member.termsVersionAccepted !== member.tontine.termsVersion
      )
        throw new ConflictException("Tontine terms must be accepted before KYC activation");
      if (
        profile?.countryCode !== member.tontine.countryCode ||
        profile.status !== "APPROVED" ||
        (profile.expiresAt !== null && profile.expiresAt <= new Date())
      )
        throw new ConflictException("KYC eligibility is not satisfied");
      if (member.status === "ACTIVE")
        return {
          status: member.status,
          kycLevelSnapshot: member.kycLevelSnapshot,
          updatedAt: member.updatedAt,
        };
      if (
        ![
          "DRAFT",
          "PENDING_CONFIGURATION",
          "PENDING_VERIFICATION",
          "PENDING_MEMBERS",
          "READY_TO_START",
        ].includes(member.tontine.status)
      )
        throw new ConflictException(
          "New membership requires the replacement workflow after activation",
        );
      const claimed = await database.tontineMember.updateMany({
        where: {
          id: member.id,
          status: "PENDING_KYC",
          termsVersionAccepted: member.tontine.termsVersion,
          tontine: {
            termsVersion: member.tontine.termsVersion,
            status: {
              in: [
                "DRAFT",
                "PENDING_CONFIGURATION",
                "PENDING_VERIFICATION",
                "PENDING_MEMBERS",
                "READY_TO_START",
              ],
            },
          },
        },
        data: { status: "ACTIVE", kycLevelSnapshot: profile.level },
      });
      if (claimed.count !== 1)
        throw new ConflictException(
          "Membership activation was already claimed or is no longer permitted",
        );
      await database.tontineAudit.create({
        data: {
          tontineId: member.tontine.id,
          actorUserId: userId,
          action: "tontine.member.kyc_activated",
          details: { kycLevel: profile.level },
        },
      });
      await this.notifications.createWithClient(
        database,
        {
          recipientUserId: userId,
          type: "tontine.membership.activated",
          category: "COMPLIANCE",
          priority: "HIGH",
          sensitivity: "PRIVATE",
          title: "Adhésion Tontine activée",
          body: "Votre vérification est validée : vous êtes maintenant membre actif de la tontine.",
          locale: "fr-FR",
          countryCode: member.tontine.countryCode,
          environment: member.tontine.environment,
          idempotencyKey: `tontine-membership-${member.id}`,
          source: "tontine-service",
          businessReference: member.tontine.publicReference,
        },
        userId,
      );
      return database.tontineMember.findUniqueOrThrow({
        where: { id: member.id },
        select: { status: true, kycLevelSnapshot: true, updatedAt: true },
      });
    });
  }
  async start(userId: string, tontineReference: string) {
    return this.withSerializableRetry(async (database) => {
      const tontine = await database.tontine.findFirst({
        where: { publicReference: tontineReference, creatorUserId: userId },
        include: {
          members: {
            where: { status: "ACTIVE" },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            include: { user: { select: { kycProfile: { select: activationKycSelect } } } },
          },
          participationShares: {
            where: { status: { not: "CANCELLED" } },
            orderBy: { shareNumber: "asc" },
            include: { holders: true },
          },
        },
      });
      if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
      if (tontine.status !== "DRAFT" && tontine.status !== "READY_TO_START")
        throw new ConflictException("Tontine cannot start from its current state");
      if (
        tontine.rotationMethod !== "FIXED_ORDER" &&
        tontine.rotationMethod !== "RANDOMIZED_BEFORE_START" &&
        tontine.rotationMethod !== "MEMBER_VOTE_BEFORE_START" &&
        tontine.rotationMethod !== "ADMIN_PROPOSED_MEMBER_APPROVED"
      )
        throw new ConflictException(
          "This rotation method requires its dedicated governance workflow",
        );
      if (tontine.members.length < tontine.minMemberCount)
        throw new ConflictException("Minimum active members is not reached");
      const eligibility = activationEligibility(
        tontine.members,
        tontine.termsVersion,
        tontine.countryCode,
        new Date(),
      );
      if (!eligibility.currentMemberConsentReady)
        throw new ConflictException(
          "Every active member must accept current tontine terms before activation",
        );
      if (!eligibility.currentMemberKycReady)
        throw new ConflictException(
          "Every active member requires current KYC eligibility before activation",
        );
      if (tontine.startDate === null)
        throw new ConflictException("Tontine start date must be configured before activation");
      const shares = tontine.participationShares;
      const sharePlan =
        shares.length === 0
          ? null
          : calculateTontineShareCalendar(tontine.contributionAmount, shares);
      if (
        shares.some(
          (share) =>
            share.status !== "ACTIVE" ||
            share.holders.some(
              (holder) =>
                holder.acceptedAt === null ||
                !tontine.members.some((member) => member.id === holder.memberId),
            ),
        )
      )
        throw new ConflictException(
          "Every participation share requires consent and active eligible holders",
        );
      if (
        sharePlan !== null &&
        !tontine.members.every((member) =>
          sharePlan.contributionByMember.some(
            (contribution) => contribution.memberId === member.id,
          ),
        )
      )
        throw new ConflictException("Every active member must hold a participation share");
      const pricing = await this.resolveContributionPricing(
        tontine.contributionAmount,
        tontine.currencyCode,
        tontine.countryCode,
        tontine.environment,
        database,
      );
      const pricingContextHash = createHash("sha256")
        .update(
          JSON.stringify({
            countryCode: tontine.countryCode,
            currencyCode: tontine.currencyCode,
            environment: tontine.environment,
            contributionAmount: tontine.contributionAmount.toString(),
            feeAmount: pricing.feeAmount.toString(),
            taxAmount: pricing.taxAmount.toString(),
            commissionAmount: pricing.commissionAmount.toString(),
          }),
        )
        .digest("hex");
      const initialDecision =
        tontine.rotationMethod === "MEMBER_VOTE_BEFORE_START" ||
        tontine.rotationMethod === "ADMIN_PROPOSED_MEMBER_APPROVED"
          ? await database.tontineDecision.findFirst({
              where: {
                tontineId: tontine.id,
                type: sharePlan === null ? "INITIAL_ROTATION" : "INITIAL_SHARE_ROTATION",
                status: "EXECUTED",
              },
              orderBy: { approvedAt: "desc" },
              select: { payload: true },
            })
          : null;
      const initialOrder =
        initialDecision === null ? null : initialRotationPayload(initialDecision.payload);
      if (
        sharePlan === null &&
        (tontine.rotationMethod === "MEMBER_VOTE_BEFORE_START" ||
          tontine.rotationMethod === "ADMIN_PROPOSED_MEMBER_APPROVED")
      ) {
        if (initialOrder === null)
          throw new ConflictException(
            "An approved complete initial rotation is required before activation",
          );
        if (
          initialOrder.memberIds.length !== tontine.members.length ||
          new Set(initialOrder.memberIds).size !== tontine.members.length ||
          !tontine.members.every((member) => initialOrder.memberIds.includes(member.id))
        )
          throw new ConflictException(
            "An approved complete initial rotation is required before activation",
          );
      }
      const startAt = tontine.startDate;
      const rotationMembers =
        tontine.rotationMethod === "RANDOMIZED_BEFORE_START"
          ? randomizeBeforeStart(tontine.members)
          : initialOrder === null
            ? tontine.members
            : initialOrder.memberIds
                .map((memberId) => tontine.members.find((member) => member.id === memberId))
                .filter(
                  (member): member is (typeof tontine.members)[number] => member !== undefined,
                );
      let rotationShares =
        tontine.rotationMethod === "RANDOMIZED_BEFORE_START"
          ? randomizeBeforeStart(shares)
          : shares;
      if (
        sharePlan !== null &&
        (tontine.rotationMethod === "MEMBER_VOTE_BEFORE_START" ||
          tontine.rotationMethod === "ADMIN_PROPOSED_MEMBER_APPROVED")
      ) {
        const payload = initialDecision?.payload;
        const references =
          typeof payload === "object" && payload !== null && "shareReferences" in payload
            ? payload.shareReferences
            : null;
        if (
          !Array.isArray(references) ||
          references.length !== shares.length ||
          new Set(references).size !== shares.length ||
          !shares.every((share) => references.includes(share.publicReference))
        )
          throw new ConflictException(
            "An approved complete share rotation is required before activation",
          );
        rotationShares = references
          .map((reference) => shares.find((share) => share.publicReference === reference))
          .filter((share): share is (typeof shares)[number] => share !== undefined);
      }
      const turns =
        sharePlan === null
          ? rotationMembers.map((member) => ({
              memberId: member.id,
              shareId: null as string | null,
              holders: [] as { memberId: string; allocationBps: number }[],
            }))
          : rotationShares.map((share) => ({
              memberId: null as string | null,
              shareId: share.id,
              holders: share.holders.map((holder) => ({
                memberId: holder.memberId,
                allocationBps: holder.allocationBps,
              })),
            }));
      const obligations =
        sharePlan?.contributionByMember ??
        rotationMembers.map((member) => ({
          memberId: member.id,
          amountBase: tontine.contributionAmount,
        }));
      const activeRule = await database.tontineRuleVersion.findFirst({
        where: { tontineId: tontine.id },
        orderBy: { version: "desc" },
        select: { id: true, gracePeriodMinutes: true, frequencyRule: true },
      });
      if (activeRule === null)
        throw new ConflictException("Tontine rule version is unavailable for activation");
      const dueTime =
        typeof activeRule.frequencyRule === "object" &&
        activeRule.frequencyRule !== null &&
        "contributionDueTime" in activeRule.frequencyRule
          ? activeRule.frequencyRule.contributionDueTime
          : null;
      const calendar = buildTontineCalendar(
        startAt,
        tontine.frequency,
        turns.length,
        dueTime,
        activeRule.gracePeriodMinutes,
      );
      const activationClaim = await database.tontine.updateMany({
        where: {
          id: tontine.id,
          status: { in: ["DRAFT", "READY_TO_START"] },
          collectionLedgerAccountId: null,
        },
        data: { status: "PENDING_CONFIGURATION" },
      });
      if (activationClaim.count !== 1)
        throw new ConflictException("Tontine activation was already claimed");
      const collectionLedgerAccount = await database.ledgerAccount.create({
        data: {
          publicReference: `led_acc_tontine_${tontine.id.replaceAll("-", "")}`,
          ownerType: "TECHNICAL",
          ownerId: tontine.id,
          type: "LIABILITY",
          subtype: "TONTINE_COLLECTION",
          currencyCode: tontine.currencyCode,
          countryCode: tontine.countryCode,
          environment: tontine.environment,
          normalBalance: "CREDIT",
        },
        select: { id: true, publicReference: true },
      });
      await database.ledgerAudit.create({
        data: {
          actorUserId: userId,
          action: "ledger.account.create",
          reason: "Tontine activation collection account",
          details: {
            tontineReference: tontine.publicReference,
            ledgerAccountReference: collectionLedgerAccount.publicReference,
          },
        },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.activate",
          details: {
            memberCount: rotationMembers.length,
            rotationMethod: tontine.rotationMethod,
            rotationUserIds: rotationMembers.map((member) => member.userId),
            pricingContextHash,
          },
        },
      });
      await Promise.all(
        rotationMembers.map((member, index) =>
          database.tontineMember.update({
            where: { id: member.id },
            data: { rotationPosition: sharePlan === null ? index + 1 : null },
          }),
        ),
      );
      await database.tontineRuleVersion.update({
        where: { id: activeRule.id },
        data: { pricingContextHash },
      });
      await Promise.all(
        turns.map(async (beneficiary, index) => {
          const scheduled = calendar[index];
          if (scheduled === undefined)
            throw new ConflictException("Tontine calendar is incomplete");
          const { opensAt, dueAt, graceEndsAt } = scheduled;
          await database.tontineRound.create({
            data: {
              tontineId: tontine.id,
              roundNumber: index + 1,
              beneficiaryMemberId: beneficiary.memberId,
              beneficiaryParticipationShareId: beneficiary.shareId,
              ...(beneficiary.shareId === null
                ? {}
                : { beneficiaryAllocationSnapshot: beneficiary.holders }),
              opensAt,
              dueAt,
              graceEndsAt,
              expectedGrossAmount:
                sharePlan?.grossAmountPerRound ??
                tontine.contributionAmount * BigInt(rotationMembers.length),
              contributions: {
                create: obligations.map((member) => ({
                  publicReference: `tcn_${randomUUID().replaceAll("-", "")}`,
                  tontineId: tontine.id,
                  memberId: member.memberId,
                  amountBase: member.amountBase,
                  amountDue: member.amountBase,
                  dueAt,
                })),
              },
            },
          });
        }),
      );
      const activated = await database.tontine.update({
        where: { id: tontine.id },
        data: {
          status: "ACTIVE",
          startDate: startAt,
          collectionLedgerAccountId: collectionLedgerAccount.id,
        },
        select: { publicReference: true, status: true, startDate: true },
      });
      await Promise.all(
        rotationMembers.map((member) =>
          this.notifications.createWithClient(
            database,
            {
              recipientUserId: member.userId,
              type: "tontine.calendar.activated",
              category: "REMINDER",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Tontine démarrée",
              body: "Votre calendrier de cotisations et de tours est maintenant disponible.",
              locale: "fr-FR",
              countryCode: tontine.countryCode,
              environment: tontine.environment,
              idempotencyKey: `tontine-calendar-${tontine.publicReference}-${member.userId}`,
              source: "tontine-service",
              businessReference: tontine.publicReference,
            },
            userId,
          ),
        ),
      );
      return activated;
    });
  }
  async listDecisions(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        members: { some: { userId, status: { not: "REMOVED" } } },
      },
      select: { id: true },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    const decisions = await this.prisma.tontineDecision.findMany({
      where: { tontineId: tontine.id },
      orderBy: { createdAt: "desc" },
      select: {
        publicReference: true,
        type: true,
        status: true,
        payload: true,
        quorumRule: true,
        expiresAt: true,
        approvedAt: true,
        createdAt: true,
        votes: { select: { voterUserId: true, choice: true, createdAt: true } },
      },
    });
    return decisions.map((decision) => ({
      ...decision,
      myVote: decision.votes.find((vote) => vote.voterUserId === userId)?.choice ?? null,
    }));
  }
  async proposeRotationSwap(
    userId: string,
    tontineReference: string,
    input: CreateRotationSwapProposalInput,
  ) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        creatorUserId: userId,
        status: { in: ["ACTIVE", "PAUSED"] },
      },
      select: {
        id: true,
        countryCode: true,
        environment: true,
        members: {
          where: { status: "ACTIVE" },
          select: {
            id: true,
            userId: true,
            rotationPosition: true,
            user: { select: { profile: { select: { mansaIdentifier: true } } } },
          },
        },
      },
    });
    if (tontine === null) throw new UnauthorizedException("Rotation swap proposal is unavailable");
    const expiresAt = new Date(input.expiresAt);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date())
      throw new BadRequestException("Decision expiry must be in the future");
    const first = tontine.members.find(
      (member) => member.user.profile?.mansaIdentifier === input.firstMemberHandle,
    );
    const second = tontine.members.find(
      (member) => member.user.profile?.mansaIdentifier === input.secondMemberHandle,
    );
    if (
      first === undefined ||
      second === undefined ||
      first.id === second.id ||
      first.rotationPosition === null ||
      second.rotationPosition === null
    )
      throw new ConflictException("Rotation swap members are invalid");
    const futureRounds = await this.prisma.tontineRound.findMany({
      where: {
        tontineId: tontine.id,
        beneficiaryMemberId: { in: [first.id, second.id] },
        opensAt: { gt: new Date() },
        payoutStatus: "NOT_READY",
      },
      select: { id: true },
    });
    if (futureRounds.length !== 2)
      throw new ConflictException("Only two future undistributed turns can be swapped");
    return this.prisma.$transaction(async (database) => {
      const openProposal = await database.tontineDecision.findFirst({
        where: { tontineId: tontine.id, status: "VOTING", type: "ROTATION_SWAP" },
        select: { publicReference: true },
      });
      if (openProposal !== null)
        throw new ConflictException("A rotation swap proposal is already open");
      const decision = await database.tontineDecision.create({
        data: {
          publicReference: `tnd_${randomUUID().replaceAll("-", "")}`,
          tontineId: tontine.id,
          type: "ROTATION_SWAP",
          status: "VOTING",
          proposedByUserId: userId,
          payload: {
            firstMemberId: first.id,
            secondMemberId: second.id,
            firstMemberHandle: input.firstMemberHandle,
            secondMemberHandle: input.secondMemberHandle,
            before: {
              firstRotationPosition: first.rotationPosition,
              secondRotationPosition: second.rotationPosition,
            },
          },
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: tontine.members.map((member) => member.userId),
            requiredApprovals: tontine.members.length,
          },
          expiresAt,
        },
        select: { publicReference: true, status: true, type: true, createdAt: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.rotation.swap_proposed",
          details: {
            decisionReference: decision.publicReference,
            firstMemberId: first.id,
            secondMemberId: second.id,
          },
        },
      });
      await Promise.all(
        tontine.members.map((member) =>
          this.notifications.createWithClient(
            database,
            {
              recipientUserId: member.userId,
              type: "tontine.rotation.swap-vote",
              category: "INFORMATION",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Vote requis pour une permutation",
              body: "Une permutation de deux tours futurs est proposée. Les tours déjà ouverts ou distribués ne sont pas concernés.",
              locale: "fr-FR",
              countryCode: tontine.countryCode,
              environment: tontine.environment,
              idempotencyKey: `tontine-rotation-swap-${decision.publicReference}-${member.userId}`,
              source: "tontine-governance",
              businessReference: tontineReference,
              correlationId: decision.publicReference,
            },
            userId,
          ),
        ),
      );
      return decision;
    });
  }
  async proposeInitialRotation(
    userId: string,
    tontineReference: string,
    memberHandles: string[],
    expiresAtInput: string,
  ) {
    const tontine = await this.prisma.tontine.findFirst({
      where: {
        publicReference: tontineReference,
        creatorUserId: userId,
        status: { in: ["DRAFT", "READY_TO_START"] },
        rotationMethod: { in: ["MEMBER_VOTE_BEFORE_START", "ADMIN_PROPOSED_MEMBER_APPROVED"] },
      },
      select: {
        id: true,
        countryCode: true,
        environment: true,
        members: {
          where: { status: "ACTIVE" },
          select: {
            id: true,
            userId: true,
            user: { select: { profile: { select: { mansaIdentifier: true } } } },
          },
        },
      },
    });
    if (tontine === null)
      throw new UnauthorizedException("Initial rotation proposal is unavailable");
    const expiresAt = new Date(expiresAtInput);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date())
      throw new BadRequestException("Decision expiry must be in the future");
    const memberIds = memberHandles.map(
      (handle) =>
        tontine.members.find((member) => member.user.profile?.mansaIdentifier === handle)?.id,
    );
    const orderedMemberIds = memberIds.filter(
      (memberId): memberId is string => memberId !== undefined,
    );
    if (
      orderedMemberIds.length !== tontine.members.length ||
      new Set(orderedMemberIds).size !== tontine.members.length
    )
      throw new ConflictException("Initial rotation must include every active member exactly once");
    return this.prisma.$transaction(async (database) => {
      const open = await database.tontineDecision.findFirst({
        where: { tontineId: tontine.id, type: "INITIAL_ROTATION", status: "VOTING" },
        select: { id: true },
      });
      if (open !== null)
        throw new ConflictException("An initial rotation proposal is already open");
      const decision = await database.tontineDecision.create({
        data: {
          publicReference: `tnd_${randomUUID().replaceAll("-", "")}`,
          tontineId: tontine.id,
          type: "INITIAL_ROTATION",
          status: "VOTING",
          proposedByUserId: userId,
          payload: { memberIds: orderedMemberIds, memberHandles },
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: tontine.members.map((member) => member.userId),
            requiredApprovals: tontine.members.length,
          },
          expiresAt,
        },
        select: { publicReference: true, status: true, type: true, createdAt: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.initial_rotation.proposed",
          details: { decisionReference: decision.publicReference, memberIds: orderedMemberIds },
        },
      });
      return decision;
    });
  }
  async proposeInitialShareRotation(
    userId: string,
    tontineReference: string,
    shareReferences: string[],
    expiresAtInput: string,
  ) {
    const expiresAt = new Date(expiresAtInput);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date())
      throw new BadRequestException("Decision expiry must be in the future");
    return this.withSerializableRetry(async (database) => {
      const tontine = await database.tontine.findFirst({
        where: {
          publicReference: tontineReference,
          creatorUserId: userId,
          status: { in: ["DRAFT", "READY_TO_START"] },
          rotationMethod: { in: ["MEMBER_VOTE_BEFORE_START", "ADMIN_PROPOSED_MEMBER_APPROVED"] },
        },
        select: {
          id: true,
          members: { where: { status: "ACTIVE" }, select: { userId: true } },
          participationShares: {
            where: { status: { not: "CANCELLED" } },
            select: { publicReference: true, status: true },
          },
        },
      });
      if (tontine === null)
        throw new UnauthorizedException("Initial share rotation is unavailable");
      if (
        tontine.members.length === 0 ||
        shareReferences.length === 0 ||
        shareReferences.length !== tontine.participationShares.length ||
        new Set(shareReferences).size !== shareReferences.length ||
        !tontine.participationShares.every(
          (share) => share.status === "ACTIVE" && shareReferences.includes(share.publicReference),
        )
      )
        throw new ConflictException(
          "Initial rotation must include every accepted share exactly once",
        );
      const open = await database.tontineDecision.findFirst({
        where: {
          tontineId: tontine.id,
          type: "INITIAL_SHARE_ROTATION",
          status: "VOTING",
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });
      if (open !== null)
        throw new ConflictException("An initial share rotation proposal is already open");
      const decision = await database.tontineDecision.create({
        data: {
          publicReference: `tnd_${randomUUID().replaceAll("-", "")}`,
          tontineId: tontine.id,
          type: "INITIAL_SHARE_ROTATION",
          status: "VOTING",
          proposedByUserId: userId,
          payload: { shareReferences },
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: tontine.members.map((member) => member.userId),
            requiredApprovals: tontine.members.length,
          },
          expiresAt,
        },
        select: { publicReference: true, status: true, type: true, createdAt: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.initial_share_rotation.proposed",
          details: { decisionReference: decision.publicReference, shareReferences },
        },
      });
      return decision;
    });
  }
  async proposeShareRotationSwap(
    userId: string,
    tontineReference: string,
    shareReferences: string[],
    expiresAtInput: string,
    reasonInput?: string,
  ) {
    const reason = reasonInput?.trim();
    if (reason !== undefined && (reason.length < 3 || reason.length > 1000))
      throw new BadRequestException("Swap reason must contain 3 to 1000 characters");
    const expiresAt = new Date(expiresAtInput);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date())
      throw new BadRequestException("Decision expiry must be in the future");
    if (shareReferences.length !== 2 || new Set(shareReferences).size !== 2)
      throw new BadRequestException("Exactly two distinct participation shares are required");
    return this.withSerializableRetry(async (database) => {
      const tontine = await database.tontine.findFirst({
        where: {
          publicReference: tontineReference,
          creatorUserId: userId,
          status: { in: ["ACTIVE", "PAUSED"] },
        },
        select: {
          id: true,
          ruleVersions: {
            orderBy: { version: "desc" },
            take: 1,
            select: { version: true, termsHash: true },
          },
          members: { where: { status: "ACTIVE" }, select: { userId: true } },
        },
      });
      if (tontine === null || tontine.members.length === 0)
        throw new UnauthorizedException("Share rotation swap is unavailable");
      if (tontine.ruleVersions.length === 0)
        throw new ConflictException("Share rotation rules are unavailable");
      const rounds = await database.tontineRound.findMany({
        where: {
          tontineId: tontine.id,
          beneficiaryParticipationShare: {
            publicReference: { in: shareReferences },
            status: "ACTIVE",
          },
          opensAt: { gt: new Date() },
          payoutStatus: "NOT_READY",
        },
        select: {
          id: true,
          roundNumber: true,
          beneficiaryParticipationShareId: true,
          beneficiaryAllocationSnapshot: true,
          contributions: { select: { status: true } },
        },
      });
      if (
        rounds.length !== 2 ||
        new Set(rounds.map((round) => round.beneficiaryParticipationShareId)).size !== 2 ||
        rounds.some(
          (round) =>
            round.beneficiaryAllocationSnapshot === null ||
            round.contributions.some((contribution) => contribution.status !== "EXPECTED"),
        )
      )
        throw new ConflictException("Only two untouched future share turns can be swapped");
      const open = await database.tontineDecision.findFirst({
        where: {
          tontineId: tontine.id,
          type: "SHARE_ROTATION_SWAP",
          status: "VOTING",
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });
      if (open !== null)
        throw new ConflictException("A share rotation swap proposal is already open");
      const decision = await database.tontineDecision.create({
        data: {
          publicReference: `tnd_${randomUUID().replaceAll("-", "")}`,
          tontineId: tontine.id,
          type: "SHARE_ROTATION_SWAP",
          status: "VOTING",
          proposedByUserId: userId,
          payload: {
            ...(reason === undefined ? {} : { reason }),
            initiatorUserId: userId,
            ruleVersion: tontine.ruleVersions[0]?.version ?? null,
            termsHash: tontine.ruleVersions[0]?.termsHash ?? null,
            positions: rounds.map((round) => ({
              roundId: round.id,
              roundNumber: round.roundNumber,
              shareId: round.beneficiaryParticipationShareId,
            })),
            shareReferences,
            roundIds: rounds.map((round) => round.id),
            shareIds: rounds.map((round) => round.beneficiaryParticipationShareId),
          },
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: tontine.members.map((member) => member.userId),
            requiredApprovals: tontine.members.length,
          },
          expiresAt,
        },
        select: { publicReference: true, status: true, type: true, createdAt: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.share_rotation.swap_proposed",
          details: {
            decisionReference: decision.publicReference,
            shareReferences,
            ...(reason === undefined ? {} : { reason }),
            initiatedBy: userId,
          },
        },
      });
      return decision;
    });
  }
  async proposeRoundDueDate(
    userId: string,
    tontineReference: string,
    roundNumber: number,
    newDueAtInput: string,
    expiresAtInput: string,
  ) {
    if (!Number.isInteger(roundNumber) || roundNumber < 1)
      throw new BadRequestException("Round number is invalid");
    const [tontine, round] = await Promise.all([
      this.prisma.tontine.findFirst({
        where: {
          publicReference: tontineReference,
          creatorUserId: userId,
          status: { in: ["ACTIVE", "PAUSED"] },
        },
        select: {
          id: true,
          countryCode: true,
          environment: true,
          members: { where: { status: "ACTIVE" }, select: { userId: true } },
        },
      }),
      this.prisma.tontineRound.findFirst({
        where: { roundNumber, tontine: { publicReference: tontineReference } },
        select: {
          id: true,
          opensAt: true,
          dueAt: true,
          graceEndsAt: true,
          payoutStatus: true,
          contributions: { select: { status: true } },
        },
      }),
    ]);
    if (tontine === null || round === null)
      throw new UnauthorizedException("Round date proposal is unavailable");
    const now = new Date();
    const newDueAt = new Date(newDueAtInput);
    const expiresAt = new Date(expiresAtInput);
    if (Number.isNaN(newDueAt.getTime()) || newDueAt <= now || newDueAt <= round.opensAt)
      throw new BadRequestException("New due date is invalid");
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= now)
      throw new BadRequestException("Decision expiry must be in the future");
    if (
      round.opensAt <= now ||
      round.payoutStatus !== "NOT_READY" ||
      round.contributions.some((contribution) => contribution.status !== "EXPECTED")
    )
      throw new ConflictException("Only an untouched future round can have its due date changed");
    const adjacentRounds = await this.prisma.tontineRound.findMany({
      where: { tontineId: tontine.id, roundNumber: { in: [roundNumber - 1, roundNumber + 1] } },
      select: { roundNumber: true, dueAt: true },
    });
    const previousDueAt =
      adjacentRounds.find((item) => item.roundNumber === roundNumber - 1)?.dueAt ?? null;
    const nextDueAt =
      adjacentRounds.find((item) => item.roundNumber === roundNumber + 1)?.dueAt ?? null;
    if (
      (previousDueAt !== null && newDueAt <= previousDueAt) ||
      (nextDueAt !== null && newDueAt >= nextDueAt)
    )
      throw new ConflictException("New due date must preserve round chronology");
    return this.withSerializableRetry(async (database) => {
      const openProposal = await database.tontineDecision.findFirst({
        where: {
          tontineId: tontine.id,
          status: "VOTING",
          expiresAt: { gt: new Date() },
          type: "ROUND_DUE_DATE_CHANGE",
        },
        select: { publicReference: true },
      });
      if (openProposal !== null)
        throw new ConflictException("A round due date proposal is already open");
      const decision = await database.tontineDecision.create({
        data: {
          publicReference: `tnd_${randomUUID().replaceAll("-", "")}`,
          tontineId: tontine.id,
          type: "ROUND_DUE_DATE_CHANGE",
          status: "VOTING",
          proposedByUserId: userId,
          payload: {
            roundNumber,
            previousDueAt: round.dueAt.toISOString(),
            newDueAt: newDueAt.toISOString(),
            previousGraceEndsAt: round.graceEndsAt?.toISOString() ?? null,
          },
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: tontine.members.map((member) => member.userId),
            requiredApprovals: tontine.members.length,
          },
          expiresAt,
        },
        select: { publicReference: true, status: true, type: true, createdAt: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.round.due_date_change_proposed",
          details: {
            decisionReference: decision.publicReference,
            roundNumber,
            previousDueAt: round.dueAt.toISOString(),
            newDueAt: newDueAt.toISOString(),
          },
        },
      });
      await Promise.all(
        tontine.members.map((member) =>
          this.notifications.createWithClient(
            database,
            {
              recipientUserId: member.userId,
              type: "tontine.round.due-date-vote",
              category: "INFORMATION",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Vote requis pour une échéance",
              body: "Une nouvelle échéance est proposée pour un tour futur. Aucune cotisation engagée ou tour ouvert ne sera modifié.",
              locale: "fr-FR",
              countryCode: tontine.countryCode,
              environment: tontine.environment,
              idempotencyKey: `tontine-round-due-date-${decision.publicReference}-${member.userId}`,
              source: "tontine-governance",
              businessReference: tontineReference,
              correlationId: decision.publicReference,
            },
            userId,
          ),
        ),
      );
      return decision;
    });
  }
  async proposeLifecycle(
    userId: string,
    tontineReference: string,
    action: "PAUSE" | "RESUME" | "CANCEL",
    expiresAtInput: string,
  ) {
    const target =
      action === "PAUSE" ? "PAUSED" : action === "RESUME" ? "ACTIVE" : "CANCEL_PENDING";
    const expected = action === "PAUSE" ? "ACTIVE" : "PAUSED";
    const tontine = await this.prisma.tontine.findFirst({
      where: { publicReference: tontineReference, creatorUserId: userId },
      select: {
        id: true,
        publicReference: true,
        status: true,
        countryCode: true,
        environment: true,
        members: { where: { status: "ACTIVE" }, select: { userId: true } },
      },
    });
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    const expiresAt = new Date(expiresAtInput);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date())
      throw new BadRequestException("Decision expiry must be in the future");
    if (
      (action !== "CANCEL" && tontine.status !== expected) ||
      (action === "CANCEL" && tontine.status !== "ACTIVE" && tontine.status !== "PAUSED")
    )
      throw new ConflictException(
        "Tontine lifecycle proposal is not allowed from its current state",
      );
    if (tontine.members.length === 0)
      throw new ConflictException("A lifecycle proposal requires active members");
    return this.withSerializableRetry(async (database) => {
      const openProposal = await database.tontineDecision.findFirst({
        where: {
          tontineId: tontine.id,
          status: "VOTING",
          expiresAt: { gt: new Date() },
          type: `LIFECYCLE_${action}`,
        },
        select: { publicReference: true },
      });
      if (openProposal !== null)
        throw new ConflictException("An equivalent lifecycle proposal is already open");
      const decision = await database.tontineDecision.create({
        data: {
          publicReference: `tnd_${randomUUID().replaceAll("-", "")}`,
          tontineId: tontine.id,
          type: `LIFECYCLE_${action}`,
          status: "VOTING",
          proposedByUserId: userId,
          payload: { action, targetStatus: target },
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: tontine.members.map((member) => member.userId),
            requiredApprovals: tontine.members.length,
          },
          expiresAt,
        },
        select: { id: true, publicReference: true, status: true, type: true, createdAt: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: tontine.id,
          actorUserId: userId,
          action: "tontine.lifecycle.proposed",
          details: {
            decisionReference: decision.publicReference,
            before: tontine.status,
            target,
            action,
          },
        },
      });
      await Promise.all(
        tontine.members.map((member) =>
          this.notifications.createWithClient(
            database,
            {
              recipientUserId: member.userId,
              type: "tontine.decision.vote",
              category: "INFORMATION",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Vote requis pour votre tontine",
              body: `Une proposition de ${action === "PAUSE" ? "pause" : action === "RESUME" ? "reprise" : "mise en annulation"} attend votre décision.`,
              locale: "fr-FR",
              countryCode: tontine.countryCode,
              environment: tontine.environment,
              idempotencyKey: `tontine-vote-${decision.publicReference}-${member.userId}`,
              source: "tontine-governance",
              businessReference: tontine.publicReference,
              correlationId: decision.publicReference,
              metadata: { decisionReference: decision.publicReference, action },
            },
            userId,
          ),
        ),
      );
      return decision;
    });
  }
  async voteDecision(
    userId: string,
    tontineReference: string,
    decisionReference: string,
    choice: "APPROVE" | "REJECT" | "ABSTAIN",
  ) {
    const result = await this.withSerializableRetry(async (database) => {
      const decision = await database.tontineDecision.findFirst({
        where: {
          publicReference: decisionReference,
          tontine: {
            publicReference: tontineReference,
            members: { some: { userId, status: "ACTIVE" } },
          },
        },
        select: {
          id: true,
          publicReference: true,
          status: true,
          type: true,
          payload: true,
          quorumRule: true,
          expiresAt: true,
          tontine: {
            select: {
              id: true,
              status: true,
              creatorUserId: true,
              countryCode: true,
              environment: true,
              members: { where: { status: "ACTIVE" }, select: { userId: true } },
            },
          },
        },
      });
      if (decision === null) throw new UnauthorizedException("Decision is unavailable");
      if (["REFUND_FUND_RELEASE", "REFUND_ROUND_REPLAN"].includes(decision.type))
        throw new ConflictException(
          "Refund consent requires its dedicated evidence-checked voting endpoint",
        );
      const notifyGovernanceResult = async (status: "EXECUTED" | "REJECTED") => {
        if (
          ![
            "LIFECYCLE_PAUSE",
            "LIFECYCLE_RESUME",
            "LIFECYCLE_CANCEL",
            "ROUND_DUE_DATE_CHANGE",
          ].includes(decision.type)
        )
          return;
        await Promise.all(
          decision.tontine.members.map((member) =>
            this.notifications.createWithClient(
              database,
              {
                recipientUserId: member.userId,
                type: "tontine.governance.result",
                category: "INFORMATION",
                priority: "HIGH",
                sensitivity: "PRIVATE",
                title: "Résultat du vote de votre tontine",
                body:
                  status === "EXECUTED"
                    ? "La décision collective a été appliquée. Consultez l’état et le calendrier du groupe."
                    : "La proposition n’a pas obtenu l’accord unanime. Aucun changement n’a été appliqué.",
                locale: "fr-FR",
                countryCode: decision.tontine.countryCode,
                environment: decision.tontine.environment,
                idempotencyKey: `tontine-result-${decision.publicReference}-${status}-${member.userId}`,
                source: "tontine-governance",
                businessReference: tontineReference,
                correlationId: decision.publicReference,
                metadata: { decisionReference: decision.publicReference, status },
              },
              userId,
            ),
          ),
        );
      };
      if (decision.expiresAt <= new Date()) {
        await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { lte: new Date() } },
          data: { status: "EXPIRED" },
        });
        return { publicReference: decision.publicReference, status: "EXPIRED" as const };
      }
      if (decision.status !== "VOTING")
        throw new ConflictException("Decision is no longer open for voting");
      const eligibleVoters = quorumVoters(decision.quorumRule);
      if (eligibleVoters.length === 0 || new Set(eligibleVoters).size !== eligibleVoters.length)
        throw new ConflictException("Decision quorum is invalid");
      if (!eligibleVoters.includes(userId))
        throw new UnauthorizedException("Only active members can vote");
      if (!decision.tontine.members.some((member) => member.userId === userId))
        throw new UnauthorizedException("Only currently active members can vote");
      if (
        eligibleVoters.length !== decision.tontine.members.length ||
        !decision.tontine.members.every((member) => eligibleVoters.includes(member.userId))
      )
        throw new ConflictException("Decision electorate changed before approval");
      await database.tontineDecisionVote.upsert({
        where: { decisionId_voterUserId: { decisionId: decision.id, voterUserId: userId } },
        create: { decisionId: decision.id, voterUserId: userId, choice },
        update: { choice },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: decision.tontine.id,
          actorUserId: userId,
          action: "tontine.decision.vote",
          details: { decisionReference: decision.publicReference, choice },
        },
      });
      const votes = await database.tontineDecisionVote.findMany({
        where: { decisionId: decision.id },
        select: { voterUserId: true, choice: true },
      });
      const allVoted = eligibleVoters.every((voterUserId) =>
        votes.some((vote) => vote.voterUserId === voterUserId),
      );
      const unanimouslyApproved =
        allVoted &&
        eligibleVoters.every((voterUserId) =>
          votes.some((vote) => vote.voterUserId === voterUserId && vote.choice === "APPROVE"),
        );
      if (!allVoted)
        return {
          publicReference: decision.publicReference,
          status: "VOTING",
          votesReceived: votes.length,
          votesRequired: eligibleVoters.length,
        };
      if (!unanimouslyApproved) {
        const claimed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
          data: { status: "REJECTED" },
        });
        if (claimed.count !== 1)
          throw new ConflictException("Decision was already finalized or expired");
        await notifyGovernanceResult("REJECTED");
        return {
          publicReference: decision.publicReference,
          status: "REJECTED",
          votesReceived: votes.length,
          votesRequired: eligibleVoters.length,
        };
      }
      if (decision.type === "MEMBER_REPLACEMENT") {
        const claimed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
          data: { status: "APPROVED", approvedAt: new Date() },
        });
        if (claimed.count !== 1)
          throw new ConflictException("Replacement decision was already finalized");
        await database.tontineAudit.create({
          data: {
            tontineId: decision.tontine.id,
            actorUserId: userId,
            action: "tontine.member.replacement_approved",
            details: {
              decisionReference: decision.publicReference,
              execution: "REQUIRES_CANDIDATE_ACCEPTANCE_AND_FINANCIAL_SETTLEMENT",
            },
          },
        });
        await this.notifications.createWithClient(
          database,
          {
            recipientUserId: decision.tontine.creatorUserId,
            type: "tontine.member.replacement-approved",
            category: "INFORMATION",
            priority: "HIGH",
            sensitivity: "PRIVATE",
            title: "Remplacement approuvé par le groupe",
            body: "L’accord collectif est enregistré. Le remplaçant doit encore accepter les règles et les obligations financières doivent être réglées avant tout transfert de position.",
            locale: "fr-FR",
            countryCode: decision.tontine.countryCode,
            environment: decision.tontine.environment,
            idempotencyKey: `tontine-replacement-approved-${decision.publicReference}`,
            source: "tontine-governance",
            businessReference: decision.publicReference,
          },
          userId,
        );
        return {
          publicReference: decision.publicReference,
          status: "APPROVED",
          votesReceived: votes.length,
          votesRequired: eligibleVoters.length,
          executable: false,
        };
      }
      if (decision.type === "ROTATION_SWAP") {
        const swap = rotationSwapPayload(decision.payload);
        if (swap === null || swap.firstMemberId === swap.secondMemberId)
          throw new ConflictException("Rotation swap decision payload is invalid");
        const claimed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
          data: { status: "EXECUTED", approvedAt: new Date() },
        });
        if (claimed.count !== 1)
          throw new ConflictException("Rotation swap decision was already finalized");
        const members = await database.tontineMember.findMany({
          where: {
            tontineId: decision.tontine.id,
            id: { in: [swap.firstMemberId, swap.secondMemberId] },
            status: "ACTIVE",
          },
          select: { id: true, rotationPosition: true },
        });
        if (members.length !== 2)
          throw new ConflictException("Rotation swap members are no longer eligible");
        const first = members.find((member) => member.id === swap.firstMemberId);
        const second = members.find((member) => member.id === swap.secondMemberId);
        if (
          first?.rotationPosition === null ||
          first?.rotationPosition === undefined ||
          second?.rotationPosition === null ||
          second?.rotationPosition === undefined
        )
          throw new ConflictException("Rotation swap positions are invalid");
        const futureRounds = await database.tontineRound.findMany({
          where: {
            tontineId: decision.tontine.id,
            beneficiaryMemberId: { in: [first.id, second.id] },
            opensAt: { gt: new Date() },
            payoutStatus: "NOT_READY",
          },
          select: { id: true, beneficiaryMemberId: true },
        });
        if (futureRounds.length !== 2)
          throw new ConflictException("Rotation swap can no longer be applied to future turns");
        await database.tontineMember.update({
          where: { id: first.id },
          data: { rotationPosition: 0 },
        });
        await database.tontineMember.update({
          where: { id: second.id },
          data: { rotationPosition: first.rotationPosition },
        });
        await database.tontineMember.update({
          where: { id: first.id },
          data: { rotationPosition: second.rotationPosition },
        });
        await Promise.all(
          futureRounds.map((round) =>
            database.tontineRound.update({
              where: { id: round.id },
              data: {
                beneficiaryMemberId: round.beneficiaryMemberId === first.id ? second.id : first.id,
              },
            }),
          ),
        );
        await database.tontineAudit.create({
          data: {
            tontineId: decision.tontine.id,
            actorUserId: userId,
            action: "tontine.rotation.swap_executed",
            details: {
              decisionReference: decision.publicReference,
              firstMemberId: first.id,
              secondMemberId: second.id,
              before: {
                firstRotationPosition: first.rotationPosition,
                secondRotationPosition: second.rotationPosition,
              },
              after: {
                firstRotationPosition: second.rotationPosition,
                secondRotationPosition: first.rotationPosition,
              },
            },
          },
        });
        return {
          publicReference: decision.publicReference,
          status: "EXECUTED",
          votesReceived: votes.length,
          votesRequired: eligibleVoters.length,
          executable: true,
        };
      }
      if (decision.type === "ROUND_DUE_DATE_CHANGE") {
        if (!["ACTIVE", "PAUSED"].includes(decision.tontine.status))
          throw new ConflictException("Round due date change requires an ongoing tontine");
        const change = roundDueDatePayload(decision.payload);
        if (change === null)
          throw new ConflictException("Round due date decision payload is invalid");
        const newDueAt = new Date(change.newDueAt);
        if (Number.isNaN(newDueAt.getTime()) || newDueAt <= new Date())
          throw new ConflictException("Round due date is no longer valid");
        const claimed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
          data: { status: "EXECUTED", approvedAt: new Date() },
        });
        if (claimed.count !== 1)
          throw new ConflictException("Round due date decision was already finalized");
        const round = await database.tontineRound.findFirst({
          where: { tontineId: decision.tontine.id, roundNumber: change.roundNumber },
          select: {
            id: true,
            opensAt: true,
            dueAt: true,
            graceEndsAt: true,
            payoutStatus: true,
            contributions: { select: { status: true } },
          },
        });
        if (
          round?.dueAt.toISOString() !== change.previousDueAt ||
          round.opensAt <= new Date() ||
          round.payoutStatus !== "NOT_READY" ||
          round.contributions.some((contribution) => contribution.status !== "EXPECTED") ||
          newDueAt <= round.opensAt
        )
          throw new ConflictException("Round due date can no longer be changed");
        const adjacentRounds = await database.tontineRound.findMany({
          where: {
            tontineId: decision.tontine.id,
            roundNumber: { in: [change.roundNumber - 1, change.roundNumber + 1] },
          },
          select: { roundNumber: true, dueAt: true },
        });
        const previousDueAt =
          adjacentRounds.find((item) => item.roundNumber === change.roundNumber - 1)?.dueAt ?? null;
        const nextDueAt =
          adjacentRounds.find((item) => item.roundNumber === change.roundNumber + 1)?.dueAt ?? null;
        if (
          (previousDueAt !== null && newDueAt <= previousDueAt) ||
          (nextDueAt !== null && newDueAt >= nextDueAt)
        )
          throw new ConflictException("Round due date no longer preserves chronology");
        const graceEndsAt =
          round.graceEndsAt === null
            ? null
            : new Date(newDueAt.getTime() + (round.graceEndsAt.getTime() - round.dueAt.getTime()));
        await database.tontineRound.update({
          where: { id: round.id },
          data: { dueAt: newDueAt, graceEndsAt },
        });
        await database.tontineContribution.updateMany({
          where: { roundId: round.id, status: "EXPECTED" },
          data: { dueAt: newDueAt },
        });
        await notifyGovernanceResult("EXECUTED");
        await database.tontineAudit.create({
          data: {
            tontineId: decision.tontine.id,
            actorUserId: userId,
            action: "tontine.round.due_date_change_executed",
            details: {
              decisionReference: decision.publicReference,
              roundNumber: change.roundNumber,
              previousDueAt: round.dueAt.toISOString(),
              newDueAt: newDueAt.toISOString(),
            },
          },
        });
        return {
          publicReference: decision.publicReference,
          status: "EXECUTED",
          votesReceived: votes.length,
          votesRequired: eligibleVoters.length,
          executable: true,
        };
      }
      if (decision.type === "INITIAL_SHARE_ROTATION") {
        if (decision.tontine.status !== "DRAFT" && decision.tontine.status !== "READY_TO_START")
          throw new ConflictException("Initial share rotation requires an unstarted tontine");
        if (
          eligibleVoters.length !== decision.tontine.members.length ||
          !decision.tontine.members.every((member) => eligibleVoters.includes(member.userId))
        )
          throw new ConflictException("Share rotation electorate changed before approval");
        const payload = decision.payload;
        const references =
          typeof payload === "object" && payload !== null && "shareReferences" in payload
            ? payload.shareReferences
            : null;
        const shares = await database.tontineParticipationShare.findMany({
          where: { tontineId: decision.tontine.id, status: { not: "CANCELLED" } },
          select: { publicReference: true, status: true },
        });
        if (
          !Array.isArray(references) ||
          references.length === 0 ||
          references.length !== shares.length ||
          new Set(references).size !== shares.length ||
          !shares.every(
            (share) => share.status === "ACTIVE" && references.includes(share.publicReference),
          )
        )
          throw new ConflictException("Initial share rotation changed before approval");
        const claimed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
          data: { status: "EXECUTED", approvedAt: new Date() },
        });
        if (claimed.count !== 1)
          throw new ConflictException("Initial share rotation was already finalized or expired");
        await database.tontineAudit.create({
          data: {
            tontineId: decision.tontine.id,
            actorUserId: userId,
            action: "tontine.initial_share_rotation.approved",
            details: { decisionReference: decision.publicReference, shareReferences: references },
          },
        });
        return { publicReference: decision.publicReference, status: "EXECUTED", executable: true };
      }
      if (decision.type === "SHARE_ROTATION_SWAP") {
        if (decision.tontine.status !== "ACTIVE" && decision.tontine.status !== "PAUSED")
          throw new ConflictException("Share rotation swap requires an ongoing tontine");
        if (
          eligibleVoters.length !== decision.tontine.members.length ||
          !decision.tontine.members.every((member) => eligibleVoters.includes(member.userId))
        )
          throw new ConflictException("Share rotation electorate changed before approval");
        const payload = decision.payload;
        const roundIds =
          typeof payload === "object" && payload !== null && "roundIds" in payload
            ? payload.roundIds
            : null;
        const shareIds =
          typeof payload === "object" && payload !== null && "shareIds" in payload
            ? payload.shareIds
            : null;
        if (
          !Array.isArray(roundIds) ||
          roundIds.length !== 2 ||
          !roundIds.every((id): id is string => typeof id === "string") ||
          new Set(roundIds).size !== 2 ||
          !Array.isArray(shareIds) ||
          shareIds.length !== 2 ||
          !shareIds.every((id): id is string => typeof id === "string") ||
          new Set(shareIds).size !== 2
        )
          throw new ConflictException("Share rotation swap payload is invalid");
        const rounds = await database.tontineRound.findMany({
          where: {
            id: { in: roundIds },
            tontineId: decision.tontine.id,
            opensAt: { gt: new Date() },
            payoutStatus: "NOT_READY",
            beneficiaryParticipationShare: { status: "ACTIVE" },
          },
          select: {
            id: true,
            beneficiaryParticipationShareId: true,
            beneficiaryAllocationSnapshot: true,
            contributions: { select: { status: true } },
          },
        });
        const first = rounds.find((round) => round.id === roundIds[0]);
        const second = rounds.find((round) => round.id === roundIds[1]);
        if (
          first === undefined ||
          second === undefined ||
          first.beneficiaryParticipationShareId !== shareIds[0] ||
          second.beneficiaryParticipationShareId !== shareIds[1] ||
          first.beneficiaryAllocationSnapshot === null ||
          second.beneficiaryAllocationSnapshot === null ||
          rounds.some((round) =>
            round.contributions.some((contribution) => contribution.status !== "EXPECTED"),
          )
        )
          throw new ConflictException("Share rotation swap can no longer be applied");
        const claimed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
          data: { status: "EXECUTED", approvedAt: new Date() },
        });
        if (claimed.count !== 1)
          throw new ConflictException("Share rotation swap was already finalized or expired");
        await database.tontineRound.update({
          where: { id: first.id },
          data: {
            beneficiaryParticipationShareId: second.beneficiaryParticipationShareId,
            beneficiaryAllocationSnapshot: second.beneficiaryAllocationSnapshot,
          },
        });
        await database.tontineRound.update({
          where: { id: second.id },
          data: {
            beneficiaryParticipationShareId: first.beneficiaryParticipationShareId,
            beneficiaryAllocationSnapshot: first.beneficiaryAllocationSnapshot,
          },
        });
        await database.tontineAudit.create({
          data: {
            tontineId: decision.tontine.id,
            actorUserId: userId,
            action: "tontine.share_rotation.swap_executed",
            details: {
              decisionReference: decision.publicReference,
              roundIds,
              shareIds,
              proof: payload,
              approvedBy: votes
                .filter((vote) => vote.choice === "APPROVE")
                .map((vote) => vote.voterUserId),
              executedAt: new Date().toISOString(),
              before: [
                { roundId: first.id, shareId: first.beneficiaryParticipationShareId },
                { roundId: second.id, shareId: second.beneficiaryParticipationShareId },
              ],
              after: [
                { roundId: first.id, shareId: second.beneficiaryParticipationShareId },
                { roundId: second.id, shareId: first.beneficiaryParticipationShareId },
              ],
            },
          },
        });
        return {
          publicReference: decision.publicReference,
          status: "EXECUTED",
          votesReceived: votes.length,
          votesRequired: eligibleVoters.length,
          executable: true,
        };
      }
      if (decision.type === "INITIAL_ROTATION") {
        const rotation = initialRotationPayload(decision.payload);
        if (rotation === null)
          throw new ConflictException("Initial rotation decision payload is invalid");
        if (
          rotation.memberIds.length !== eligibleVoters.length ||
          new Set(rotation.memberIds).size !== eligibleVoters.length
        )
          throw new ConflictException("Initial rotation decision payload is invalid");
        const claimed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
          data: { status: "EXECUTED", approvedAt: new Date() },
        });
        if (claimed.count !== 1)
          throw new ConflictException("Initial rotation decision was already finalized");
        await database.tontineAudit.create({
          data: {
            tontineId: decision.tontine.id,
            actorUserId: userId,
            action: "tontine.initial_rotation.approved",
            details: { decisionReference: decision.publicReference, memberIds: rotation.memberIds },
          },
        });
        return {
          publicReference: decision.publicReference,
          status: "EXECUTED",
          votesReceived: votes.length,
          votesRequired: eligibleVoters.length,
          executable: true,
        };
      }
      const target =
        decision.type === "LIFECYCLE_PAUSE"
          ? "PAUSED"
          : decision.type === "LIFECYCLE_RESUME"
            ? "ACTIVE"
            : decision.type === "LIFECYCLE_CANCEL"
              ? "CANCEL_PENDING"
              : null;
      if (target === null) throw new ConflictException("Decision action is not executable");
      const expected = target === "PAUSED" ? "ACTIVE" : "PAUSED";
      const claimed = await database.tontineDecision.updateMany({
        where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
        data: { status: "EXECUTED", approvedAt: new Date() },
      });
      if (claimed.count !== 1)
        throw new ConflictException("Lifecycle decision was already finalized or expired");
      const updated = await database.tontine.updateMany({
        where: {
          id: decision.tontine.id,
          status: target === "CANCEL_PENDING" ? { in: ["ACTIVE", "PAUSED"] } : expected,
        },
        data: { status: target },
      });
      if (updated.count !== 1)
        throw new ConflictException("Tontine lifecycle changed before the vote completed");
      await notifyGovernanceResult("EXECUTED");
      await database.tontineAudit.create({
        data: {
          tontineId: decision.tontine.id,
          actorUserId: userId,
          action: "tontine.lifecycle.executed",
          details: {
            decisionReference: decision.publicReference,
            before: decision.tontine.status,
            after: target,
            approvedBy: eligibleVoters,
            executedAt: new Date().toISOString(),
          },
        },
      });
      return {
        publicReference: decision.publicReference,
        status: "EXECUTED",
        targetStatus: target,
        votesReceived: votes.length,
        votesRequired: eligibleVoters.length,
      };
    });
    if (result.status === "EXPIRED") throw new ConflictException("Decision has expired");
    return result;
  }
}
