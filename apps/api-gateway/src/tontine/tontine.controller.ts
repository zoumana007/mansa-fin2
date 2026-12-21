import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  Post,
  Query,
  Req,
  StreamableFile,
} from "@nestjs/common";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from "class-validator";
import {
  RequireAuthenticated,
  RequireMfa,
  RequirePermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TontineService, type CreateTontineDraftInput } from "./tontine.service.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { TontinePayoutService } from "./tontine-payout.service.js";
import { TontineIncidentDocumentService } from "./tontine-incident-document.service.js";
import { TontineRefundService } from "./tontine-refund.service.js";
import { TontineReducedPayoutSettlementService } from "./tontine-reduced-payout-settlement.service.js";
import { renderTontineReceiptPdf } from "./tontine-receipt-pdf.js";

class ConfigurePayoutPricingDto {
  @IsUUID() pricingRuleId!: string;
  @IsString() @Length(3, 500) note!: string;
}
class ReviewPayoutDto {
  @IsIn(["APPROVE", "REJECT"]) choice!: "APPROVE" | "REJECT";
  @IsString() @Length(3, 500) note!: string;
}
class RefundModeContextDto {
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,29}$/) environment!: string;
}
class ConfigureRefundModeDto extends RefundModeContextDto {
  @IsOptional() @IsBoolean() enableAutomaticExecution?: boolean;
  @IsIn(["MANUAL", "AUTOMATIC"]) mode!: "MANUAL" | "AUTOMATIC";
  @IsString() @Length(3, 500) note!: string;
}
class PrepareRefundDto extends RefundModeContextDto {
  @Matches(/^[1-9]\d{0,18}$/) amount!: string;
  @Matches(/^[A-Za-z0-9_.-]{8,150}$/) idempotencyKey!: string;
  @IsString() @Length(3, 500) note!: string;
}
class ReviewRefundDto extends RefundModeContextDto {
  @IsIn(["APPROVE", "REJECT"]) choice!: "APPROVE" | "REJECT";
  @IsString() @Length(3, 500) note!: string;
}
class PrepareAutomaticRefundDto extends RefundModeContextDto {
  @Matches(/^[A-Za-z0-9_.-]{8,150}$/) idempotencyKey!: string;
  @IsString() @Length(3, 500) note!: string;
}
class ProposeRefundConsentDto extends RefundModeContextDto {
  @IsDateString() expiresAt!: string;
}
class VoteRefundConsentDto extends RefundModeContextDto {
  @IsIn(["APPROVE", "REJECT", "ABSTAIN"]) choice!: "APPROVE" | "REJECT" | "ABSTAIN";
}

class CreateTontineDraftDto implements CreateTontineDraftInput {
  @IsOptional() @IsString() @Length(8, 150) @Matches(/^[A-Za-z0-9_-]+$/) idempotencyKey?: string;
  @IsString() @Length(2, 120) name!: string;
  @IsOptional() @IsString() @Length(1, 1000) description?: string;
  @IsString() type!: string;
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @Matches(/^[1-9]\d*$/) contributionAmount!: string;
  @IsString() frequency!: string;
  @IsInt() @Min(2) @Max(10_000) memberTargetCount!: number;
  @IsInt() @Min(2) @Max(10_000) minMemberCount!: number;
  @IsInt() @Min(2) @Max(10_000) maxMemberCount!: number;
  @IsDateString() startDate!: string;
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/) contributionDueTime!: string;
  @IsInt() @Min(0) @Max(10_080) gracePeriodMinutes!: number;
  @IsString() rotationMethod!: string;
  @IsString() @Length(1, 100) termsVersion!: string;
  @IsString() @Length(2, 30) environment!: string;
  @IsOptional() @IsObject() sharePolicy?: CreateTontineDraftInput["sharePolicy"];
  @IsOptional() @IsObject() deathPolicy?: CreateTontineDraftInput["deathPolicy"];
  @IsOptional() @IsObject() governancePolicy?: CreateTontineDraftInput["governancePolicy"];
}
class InviteTontineMemberDto {
  @IsString() @Length(3, 30) @Matches(/^[a-z0-9_.-]+$/) recipientHandle!: string;
  @IsDateString() expiresAt!: string;
}
class CreateLifecycleProposalDto {
  @IsIn(["PAUSE", "RESUME", "CANCEL"])
  action!: "PAUSE" | "RESUME" | "CANCEL";
  @IsDateString() expiresAt!: string;
}
class VoteTontineDecisionDto {
  @IsIn(["APPROVE", "REJECT", "ABSTAIN"])
  choice!: "APPROVE" | "REJECT" | "ABSTAIN";
}
class InitiateTontineContributionDto {
  @IsUUID() sourceWalletId!: string;
  @IsString() @Length(8, 150) idempotencyKey!: string;
}
class QuoteTontineContributionDto {
  @IsUUID() sourceWalletId!: string;
}
class CreateTontineExitRequestDto {
  @IsString() @Length(3, 500) reason!: string;
}
class CreateReplacementProposalDto {
  @IsString() @Length(3, 30) @Matches(/^[a-z0-9_.-]+$/) candidateHandle!: string;
  @IsDateString() expiresAt!: string;
}
class AcceptReplacementDto {
  @IsString() @Length(1, 100) termsVersion!: string;
  @IsString() @Matches(/^[a-f0-9]{64}$/) commitmentHash!: string;
}
class AcceptTontineTermsDto {
  @IsString() @Length(1, 100) termsVersion!: string;
}
class CreateTontineDisputeDto {
  @IsIn([
    "CONTRIBUTION_CONTESTED",
    "LATE_STATUS_CONTESTED",
    "ROTATION_ORDER_CONTESTED",
    "REPLACEMENT_CONTESTED",
    "PAYOUT_NOT_RECEIVED",
    "AMOUNT_ERROR",
    "SUSPECTED_FRAUD",
    "EARLY_CLOSURE",
    "OTHER_ALLOWED",
  ])
  type!: string;
  @IsOptional() @IsString() @Length(1, 150) subjectReference?: string;
  @IsString() @Length(3, 1000) reason!: string;
}
class ReportTontineMemberIncidentDto {
  @IsIn(["DEATH", "INCAPACITY"]) type!: "DEATH" | "INCAPACITY";
  @IsString() @Length(3, 1000) reason!: string;
}
class ReviewTontineMemberIncidentDto {
  @IsIn(["REQUEST_EVIDENCE", "BEGIN_REVIEW", "APPROVE", "REJECT", "CLOSE"])
  action!: "REQUEST_EVIDENCE" | "BEGIN_REVIEW" | "APPROVE" | "REJECT" | "CLOSE";
  @IsOptional() @IsString() @Length(3, 1000) note?: string;
}
class AttachTontineMemberIncidentEvidenceDto {
  @IsString() @Length(8, 150) @Matches(/^[A-Za-z0-9_-]+$/) secureDocumentReference!: string;
  @IsOptional() @IsString() @Length(1, 1000) description?: string;
}
class PrepareTontineIncidentDocumentDto {
  @IsString() @Matches(/^[a-f0-9]{64}$/) contentHash!: string;
  @IsIn(["application/pdf", "image/jpeg", "image/png"]) contentType!: string;
  @IsInt() @Min(1) @Max(10 * 1024 * 1024) byteSize!: number;
}
class ReviewTontineIncidentQueueDto {
  @IsString() @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,29}$/) environment!: string;
  @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @IsOptional()
  @IsIn(["REPORTED", "EVIDENCE_REQUIRED", "UNDER_REVIEW", "APPROVED", "REJECTED", "CLOSED"])
  status?: "REPORTED" | "EVIDENCE_REQUIRED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "CLOSED";
  @IsOptional() @Matches(/^tni_[a-f0-9]{32}$/) cursor?: string;
}
class ReviewTontineDisputeQueueDto {
  @IsString() @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,29}$/) environment!: string;
  @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @IsOptional()
  @IsIn([
    "OPEN",
    "TRIAGED",
    "EVIDENCE_REQUESTED",
    "UNDER_REVIEW",
    "RESOLVED",
    "APPEAL_ALLOWED",
    "FINAL",
  ])
  status?:
    | "OPEN"
    | "TRIAGED"
    | "EVIDENCE_REQUESTED"
    | "UNDER_REVIEW"
    | "RESOLVED"
    | "APPEAL_ALLOWED"
    | "FINAL";
  @IsOptional() @IsString() @Length(1, 120) search?: string;
  @IsOptional() @Matches(/^tndsp_[a-f0-9]{32}$/) cursor?: string;
}
class CreateTontineParticipationShareDto {
  @IsOptional() @IsString() @Matches(/^[A-Za-z0-9_-]{8,150}$/) idempotencyKey?: string;
  @IsIn(["INDIVIDUAL", "SHARED"]) payoutMode!: "INDIVIDUAL" | "SHARED";
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @Length(3, 30, { each: true })
  @Matches(/^[a-z0-9_.-]+$/, { each: true })
  holderHandles!: string[];
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(10_000, { each: true })
  allocationBps!: number[];
}
class ReviewTontineDisputeDto {
  @IsIn(["TRIAGE", "REQUEST_EVIDENCE", "BEGIN_REVIEW", "RESOLVE", "ALLOW_APPEAL", "FINALIZE"])
  action!: "TRIAGE" | "REQUEST_EVIDENCE" | "BEGIN_REVIEW" | "RESOLVE" | "ALLOW_APPEAL" | "FINALIZE";
  @IsOptional() @IsString() @Length(3, 1000) note?: string;
}
class AttachTontineDisputeEvidenceDto {
  @IsString() @Length(3, 50) financialDocumentReference!: string;
  @IsOptional() @IsString() @Length(1, 1000) description?: string;
}
class CreateRotationSwapProposalDto {
  @IsString() @Length(3, 30) @Matches(/^[a-z0-9_.-]+$/) firstMemberHandle!: string;
  @IsString() @Length(3, 30) @Matches(/^[a-z0-9_.-]+$/) secondMemberHandle!: string;
  @IsDateString() expiresAt!: string;
}
class CreateRoundDueDateProposalDto {
  @IsInt() @Min(1) roundNumber!: number;
  @IsDateString() newDueAt!: string;
  @IsDateString() expiresAt!: string;
}
class CreateInitialRotationProposalDto {
  @IsString({ each: true })
  @Length(3, 30, { each: true })
  @Matches(/^[a-z0-9_.-]+$/, { each: true })
  memberHandles!: string[];
  @IsDateString() expiresAt!: string;
}
class CreateInitialShareRotationProposalDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @Length(3, 50, { each: true })
  shareReferences!: string[];
  @IsDateString() expiresAt!: string;
}
class CreateShareRotationSwapProposalDto extends CreateInitialShareRotationProposalDto {
  @IsString() @Length(3, 1000) reason!: string;
}

@Controller("v1/tontines")
@RequireAuthenticated()
export class TontineController {
  constructor(
    private readonly tontines: TontineService,
    private readonly payouts: TontinePayoutService,
    private readonly incidentDocuments: TontineIncidentDocumentService,
    private readonly refunds: TontineRefundService,
    private readonly reducedSettlements: TontineReducedPayoutSettlementService,
  ) {}
  @Get(":publicReference/contributions/:contributionReference/automatic-refund-quote")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  automaticRefundQuote(
    @Param("publicReference") reference: string,
    @Param("contributionReference") contribution: string,
    @Query() input: RefundModeContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.automaticQuote(
      request.authentication.userId,
      reference,
      contribution,
      input,
    );
  }
  @Get(":publicReference/refund-instructions/:refundReference/consent-preview")
  @RequireMfa()
  @Header("Cache-Control", "private, no-store")
  previewRefundConsent(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.previewConsent(request.authentication.userId, reference, refund);
  }
  @Post(":publicReference/refund-instructions/:refundReference/consent")
  @RequireMfa()
  proposeRefundConsent(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Body() input: ProposeRefundConsentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.proposeConsent(request.authentication.userId, reference, refund, input);
  }
  @Post(":publicReference/refund-consents/:decisionReference/votes")
  @RequireMfa()
  voteRefundConsent(
    @Param("publicReference") reference: string,
    @Param("decisionReference") decision: string,
    @Body() input: VoteRefundConsentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.voteConsent(request.authentication.userId, reference, decision, input);
  }
  @Get(":publicReference/refund-instructions/:refundReference/compliance")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  readRefundCompliance(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Query() input: RefundModeContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.read(request.authentication.userId, reference, refund, input);
  }
  @Get(":publicReference/refund-instructions/:refundReference/fraud")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.fraudReview)
  @Header("Cache-Control", "private, no-store")
  readRefundFraud(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Query() input: RefundModeContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.read(request.authentication.userId, reference, refund, input);
  }
  @Post(":publicReference/contributions/:contributionReference/refund-instructions")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  prepareRefund(
    @Param("publicReference") reference: string,
    @Param("contributionReference") contribution: string,
    @Body() input: PrepareRefundDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.prepare(request.authentication.userId, reference, contribution, input);
  }
  @Post(":publicReference/contributions/:contributionReference/automatic-refund-instructions")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  prepareAutomaticRefund(
    @Param("publicReference") reference: string,
    @Param("contributionReference") contribution: string,
    @Body() input: PrepareAutomaticRefundDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.prepareAutomatic(
      request.authentication.userId,
      reference,
      contribution,
      input,
    );
  }
  @Post(":publicReference/refund-instructions/:refundReference/compliance-review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  reviewRefundCompliance(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Body() input: ReviewRefundDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.review(
      request.authentication.userId,
      reference,
      refund,
      input,
      "COMPLIANCE",
      input.choice === "APPROVE",
      input.note,
    );
  }
  @Post(":publicReference/refund-instructions/:refundReference/fraud-review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.fraudReview)
  reviewRefundFraud(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Body() input: ReviewRefundDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.refunds.review(
      request.authentication.userId,
      reference,
      refund,
      input,
      "FRAUD",
      input.choice === "APPROVE",
      input.note,
    );
  }
  @Get(":publicReference/refund-mode")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  refundMode(@Param("publicReference") reference: string, @Query() input: RefundModeContextDto) {
    return this.payouts.refundMode(reference, input.countryCode, input.environment);
  }
  @Get(":publicReference/contributions/:contributionReference/refund-assessment")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  refundAssessment(
    @Param("publicReference") reference: string,
    @Param("contributionReference") contribution: string,
    @Query() input: RefundModeContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payouts.refundAssessment(
      request.authentication.userId,
      reference,
      contribution,
      input.countryCode,
      input.environment,
    );
  }
  @Post(":publicReference/refund-mode")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  configureRefundMode(
    @Param("publicReference") reference: string,
    @Body() input: ConfigureRefundModeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payouts.configureRefundMode(request.authentication.userId, reference, input);
  }
  @Post(":publicReference/payout-pricing")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  configurePayoutPricing(
    @Param("publicReference") reference: string,
    @Body() input: ConfigurePayoutPricingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payouts.configurePricing(
      request.authentication.userId,
      reference,
      input.pricingRuleId,
      input.note,
    );
  }
  @Post(":publicReference/rounds/:roundNumber/payout-prepare")
  @RequireMfa()
  preparePayout(
    @Param("publicReference") reference: string,
    @Param("roundNumber") number: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payouts.prepare(request.authentication.userId, reference, Number(number));
  }
  @Get(":publicReference/rounds/:roundNumber/payout-entitlements")
  @RequireMfa()
  @Header("Cache-Control", "private, no-store")
  exactPayoutEntitlements(
    @Param("publicReference") reference: string,
    @Param("roundNumber") number: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payouts.exactEntitlements(request.authentication.userId, reference, Number(number));
  }
  @Post(":publicReference/rounds/:roundNumber/payout-compliance-review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  reviewPayoutCompliance(
    @Param("publicReference") reference: string,
    @Param("roundNumber") number: string,
    @Body() input: ReviewPayoutDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payouts.review(
      request.authentication.userId,
      reference,
      Number(number),
      "COMPLIANCE",
      input.choice === "APPROVE",
      input.note,
    );
  }
  @Post(":publicReference/rounds/:roundNumber/payout-fraud-review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.fraudReview)
  reviewPayoutFraud(
    @Param("publicReference") reference: string,
    @Param("roundNumber") number: string,
    @Body() input: ReviewPayoutDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payouts.review(
      request.authentication.userId,
      reference,
      Number(number),
      "FRAUD",
      input.choice === "APPROVE",
      input.note,
    );
  }
  @Post(":publicReference/rounds/:roundNumber/payout-execute")
  @RequireMfa()
  executePayout(
    @Param("publicReference") reference: string,
    @Param("roundNumber") number: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payouts.execute(request.authentication.userId, reference, Number(number));
  }
  @Get(":publicReference/payouts")
  @Header("Cache-Control", "private, no-store")
  async payoutsHistory(
    @Param("publicReference") reference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const actor = request.authentication.userId;
    const original = await this.payouts.history(actor, reference);
    const reduced = await this.reducedSettlements.history(actor, reference);
    return [...original, ...reduced]
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
      .slice(0, 100);
  }
  @Get(":publicReference/rounds/:roundNumber/payout-receipt")
  @Header("Cache-Control", "private, no-store")
  async payoutReceipt(
    @Param("publicReference") reference: string,
    @Param("roundNumber") number: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return (
      (await this.reducedSettlements.receiptForRound(
        request.authentication.userId,
        reference,
        Number(number),
      )) ?? this.payouts.receipt(request.authentication.userId, reference, Number(number))
    );
  }
  @Get(":publicReference/rounds/:roundNumber/payout-receipt/pdf")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async payoutReceiptPdf(
    @Param("publicReference") reference: string,
    @Param("roundNumber") number: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const reduced = await this.reducedSettlements.receiptForRound(
      request.authentication.userId,
      reference,
      Number(number),
    );
    const pdf =
      reduced === null
        ? await this.payouts.receiptPdf(request.authentication.userId, reference, Number(number))
        : await renderTontineReceiptPdf(reduced);
    return new StreamableFile(pdf, {
      type: "application/pdf",
      disposition: 'attachment; filename="mansa-recu-tontine.pdf"',
      length: pdf.length,
    });
  }
  @Post() createDraft(@Body() input: CreateTontineDraftDto, @Req() request: AuthenticatedRequest) {
    return this.tontines.createDraft(input, request.authentication.userId);
  }
  @Get("me") listMine(@Req() request: AuthenticatedRequest) {
    return this.tontines.listMine(request.authentication.userId);
  }
  @Get("invitations/me") pendingInvitations(@Req() request: AuthenticatedRequest) {
    return this.tontines.pendingInvitations(request.authentication.userId);
  }
  @Get(":publicReference") detail(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.detail(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/start-readiness") startReadiness(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.startReadiness(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/rounds") rounds(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.rounds(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/rounds/:roundNumber/payout-readiness") payoutReadiness(
    @Param("publicReference") publicReference: string,
    @Param("roundNumber") roundNumber: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.payoutReadiness(
      request.authentication.userId,
      publicReference,
      Number(roundNumber),
    );
  }
  @Post(":publicReference/rounds/:roundNumber/payout-review") requestPayoutReview(
    @Param("publicReference") publicReference: string,
    @Param("roundNumber") roundNumber: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.requestPayoutReview(
      request.authentication.userId,
      publicReference,
      Number(roundNumber),
    );
  }
  @Get(":publicReference/rounds/:roundNumber/reconciliation") reconcileRound(
    @Param("publicReference") publicReference: string,
    @Param("roundNumber") roundNumber: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.reconcileRound(
      request.authentication.userId,
      publicReference,
      Number(roundNumber),
    );
  }
  @Get(":publicReference/contributions/me") contributions(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.contributionSchedule(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/dashboard") dashboard(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.dashboard(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/metrics") metrics(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.metrics(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/late-members") lateMembers(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.lateMembers(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/members") members(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.memberRoster(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/participation-shares") participationShares(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.listParticipationShares(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/participation-shares/calendar-preview") participationShareCalendarPreview(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.participationShareCalendarPreview(
      request.authentication.userId,
      publicReference,
    );
  }
  @Post(":publicReference/participation-shares") createParticipationShare(
    @Param("publicReference") publicReference: string,
    @Body() input: CreateTontineParticipationShareDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.createParticipationShare(
      request.authentication.userId,
      publicReference,
      input,
    );
  }
  @Post(":publicReference/participation-shares/:shareReference/accept") acceptParticipationShare(
    @Param("publicReference") publicReference: string,
    @Param("shareReference") shareReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.acceptParticipationShare(
      request.authentication.userId,
      publicReference,
      shareReference,
    );
  }
  @Get(":publicReference/audit") audit(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.audit(request.authentication.userId, publicReference);
  }
  @Post("contributions/:contributionReference/quote") quoteContribution(
    @Param("contributionReference") contributionReference: string,
    @Body() input: QuoteTontineContributionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.quoteContribution(
      request.authentication.userId,
      contributionReference,
      input,
    );
  }
  @Post("contributions/:contributionReference/initiate") initiateContribution(
    @Param("contributionReference") contributionReference: string,
    @Body() input: InitiateTontineContributionDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    return this.tontines.initiateContributionIdempotent(
      request.authentication.userId,
      contributionReference,
      input,
      key,
    );
  }
  @Post("contributions/:contributionReference/settle") settleContribution(
    @Param("contributionReference") contributionReference: string,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key?: string,
    @Body() body?: unknown,
  ) {
    return this.tontines.settleContributionIdempotent(
      request.authentication.userId,
      contributionReference,
      key,
      body,
    );
  }
  @Post(":publicReference/membership/exit-requests") requestExit(
    @Param("publicReference") publicReference: string,
    @Body() input: CreateTontineExitRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.requestExit(request.authentication.userId, publicReference, input.reason);
  }
  @Get(":publicReference/membership/exit-requests") exitRequests(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.listExitRequests(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/membership/exit-requests/:exitRequestReference/cancel") cancelExitRequest(
    @Param("publicReference") publicReference: string,
    @Param("exitRequestReference") exitRequestReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.cancelExitRequest(
      request.authentication.userId,
      publicReference,
      exitRequestReference,
    );
  }
  @Post(":publicReference/membership/exit-requests/:exitRequestReference/replacement-proposals")
  proposeReplacement(
    @Param("publicReference") publicReference: string,
    @Param("exitRequestReference") exitRequestReference: string,
    @Body() input: CreateReplacementProposalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.proposeReplacement(
      request.authentication.userId,
      publicReference,
      exitRequestReference,
      input,
    );
  }
  @Get(":publicReference/replacement-decisions/:decisionReference/terms") replacementCandidateTerms(
    @Param("publicReference") publicReference: string,
    @Param("decisionReference") decisionReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.replacementCandidateTerms(
      request.authentication.userId,
      publicReference,
      decisionReference,
    );
  }
  @Get("replacement-invitations/me") replacementInvitations(@Req() request: AuthenticatedRequest) {
    return this.tontines.replacementInvitations(request.authentication.userId);
  }
  @Post(":publicReference/replacement-decisions/:decisionReference/accept") acceptReplacement(
    @Param("publicReference") publicReference: string,
    @Param("decisionReference") decisionReference: string,
    @Body() input: AcceptReplacementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.acceptReplacement(
      request.authentication.userId,
      publicReference,
      decisionReference,
      input.termsVersion,
      input.commitmentHash,
    );
  }
  @Post(":publicReference/replacement-decisions/:decisionReference/execute")
  @RequireMfa()
  executeReplacement(
    @Param("publicReference") publicReference: string,
    @Param("decisionReference") decisionReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.executeReplacement(
      request.authentication.userId,
      publicReference,
      decisionReference,
    );
  }
  @Get(":publicReference/replacement-decisions/:decisionReference/readiness") replacementReadiness(
    @Param("publicReference") publicReference: string,
    @Param("decisionReference") decisionReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.replacementReadiness(
      request.authentication.userId,
      publicReference,
      decisionReference,
    );
  }
  @Post("invitations/:publicReference/accept") accept(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.acceptInvitation(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/invitations") invite(
    @Param("publicReference") publicReference: string,
    @Body() input: InviteTontineMemberDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.invite(request.authentication.userId, publicReference, input);
  }
  @Get(":publicReference/invitations") sentInvitations(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.sentInvitations(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/invitations/:invitationReference/revoke") revokeInvitation(
    @Param("publicReference") publicReference: string,
    @Param("invitationReference") invitationReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.revokeInvitation(
      request.authentication.userId,
      publicReference,
      invitationReference,
    );
  }
  @Post(":publicReference/membership/refresh-kyc") refreshKyc(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.refreshMembershipKyc(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/membership/accept-terms") acceptTerms(
    @Param("publicReference") publicReference: string,
    @Body() input: AcceptTontineTermsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.acceptMembershipTerms(
      request.authentication.userId,
      publicReference,
      input.termsVersion,
    );
  }
  @Get(":publicReference/membership/terms") membershipTerms(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.membershipTerms(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/disputes") openDispute(
    @Param("publicReference") publicReference: string,
    @Body() input: CreateTontineDisputeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.openDispute(request.authentication.userId, publicReference, input);
  }
  @Get("review/disputes")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.disputeResolve)
  @Header("Cache-Control", "private, no-store")
  reviewDisputeQueue(@Query() input: ReviewTontineDisputeQueueDto) {
    return this.tontines.listDisputesForReview(input);
  }
  @Get(":publicReference/disputes") disputes(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.listDisputes(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/members/:memberHandle/incidents") reportMemberIncident(
    @Param("publicReference") publicReference: string,
    @Param("memberHandle") memberHandle: string,
    @Body() input: ReportTontineMemberIncidentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.reportMemberIncident(
      request.authentication.userId,
      publicReference,
      memberHandle,
      input.type,
      input.reason,
    );
  }
  @Get("review/member-incidents")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  reviewIncidentQueue(@Query() input: ReviewTontineIncidentQueueDto) {
    return this.tontines.listMemberIncidentsForReview(input);
  }
  @Get(":publicReference/member-incidents") memberIncidents(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.listMemberIncidents(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/member-incidents/:incidentReference/review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  reviewIncidentDetail(
    @Param("publicReference") publicReference: string,
    @Param("incidentReference") incidentReference: string,
  ) {
    return this.tontines.memberIncidentForReview(publicReference, incidentReference);
  }
  @Post(":publicReference/member-incidents/:incidentReference/evidence")
  attachMemberIncidentEvidence(
    @Param("publicReference") publicReference: string,
    @Param("incidentReference") incidentReference: string,
    @Body() input: AttachTontineMemberIncidentEvidenceDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.attachMemberIncidentEvidence(
      request.authentication.userId,
      publicReference,
      incidentReference,
      input.secureDocumentReference,
      input.description,
    );
  }
  @Post(":publicReference/member-incidents/:incidentReference/documents/upload")
  prepareIncidentDocument(
    @Param("publicReference") publicReference: string,
    @Param("incidentReference") incidentReference: string,
    @Body() input: PrepareTontineIncidentDocumentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.incidentDocuments.prepareUpload(
      request.authentication.userId,
      publicReference,
      incidentReference,
      input,
    );
  }
  @Post(":publicReference/member-incidents/:incidentReference/documents/:documentReference/confirm")
  confirmIncidentDocument(
    @Param("publicReference") publicReference: string,
    @Param("incidentReference") incidentReference: string,
    @Param("documentReference") documentReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.incidentDocuments.confirmUpload(
      request.authentication.userId,
      publicReference,
      incidentReference,
      documentReference,
    );
  }
  @Get(":publicReference/member-incidents/:incidentReference/evidence")
  memberIncidentEvidence(
    @Param("publicReference") publicReference: string,
    @Param("incidentReference") incidentReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.listMemberIncidentEvidence(
      request.authentication.userId,
      publicReference,
      incidentReference,
    );
  }
  @Get(":publicReference/member-incidents/:incidentReference/evidence/review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  reviewMemberIncidentEvidence(
    @Param("publicReference") publicReference: string,
    @Param("incidentReference") incidentReference: string,
  ) {
    return this.tontines.listMemberIncidentEvidenceForReview(publicReference, incidentReference);
  }
  @Get(":publicReference/member-incidents/:incidentReference/evidence/:evidenceReference/download")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async downloadIncidentEvidence(
    @Param("publicReference") publicReference: string,
    @Param("incidentReference") incidentReference: string,
    @Param("evidenceReference") evidenceReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const file = await this.incidentDocuments.downloadEvidence(
      request.authentication.userId,
      publicReference,
      incidentReference,
      evidenceReference,
    );
    return new StreamableFile(file.bytes, {
      type: file.contentType,
      disposition: `attachment; filename="${file.filename}"`,
      length: file.bytes.length,
    });
  }
  @Get(
    ":publicReference/member-incidents/:incidentReference/evidence/:evidenceReference/download/review",
  )
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async downloadIncidentEvidenceForReview(
    @Param("publicReference") publicReference: string,
    @Param("incidentReference") incidentReference: string,
    @Param("evidenceReference") evidenceReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const file = await this.incidentDocuments.downloadEvidence(
      request.authentication.userId,
      publicReference,
      incidentReference,
      evidenceReference,
      true,
    );
    return new StreamableFile(file.bytes, {
      type: file.contentType,
      disposition: `attachment; filename="${file.filename}"`,
      length: file.bytes.length,
    });
  }
  @Post(":publicReference/member-incidents/:incidentReference/review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  reviewMemberIncident(
    @Param("publicReference") publicReference: string,
    @Param("incidentReference") incidentReference: string,
    @Body() input: ReviewTontineMemberIncidentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.transitionMemberIncident(
      request.authentication.userId,
      publicReference,
      incidentReference,
      input.action,
      input.note,
    );
  }
  @Post(":publicReference/disputes/:disputeReference/review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.disputeResolve)
  reviewDispute(
    @Param("publicReference") publicReference: string,
    @Param("disputeReference") disputeReference: string,
    @Body() input: ReviewTontineDisputeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.transitionDispute(
      request.authentication.userId,
      publicReference,
      disputeReference,
      input.action,
      input.note,
    );
  }
  @Get(":publicReference/disputes/:disputeReference/review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.disputeResolve)
  @Header("Cache-Control", "private, no-store")
  disputeForReview(
    @Param("publicReference") publicReference: string,
    @Param("disputeReference") disputeReference: string,
  ) {
    return this.tontines.disputeForReview(publicReference, disputeReference);
  }
  @Get(":publicReference/disputes/:disputeReference/evidence/:evidenceReference/pdf/review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.disputeResolve)
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async disputeEvidencePdf(
    @Param("publicReference") reference: string,
    @Param("disputeReference") dispute: string,
    @Param("evidenceReference") evidence: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const pdf = await this.payouts.disputeEvidencePdf(
      request.authentication.userId,
      reference,
      dispute,
      evidence,
    );
    return new StreamableFile(pdf, {
      type: "application/pdf",
      disposition: 'attachment; filename="mansa-preuve-litige-tontine.pdf"',
      length: pdf.length,
    });
  }
  @Post(":publicReference/disputes/:disputeReference/evidence")
  attachDisputeEvidence(
    @Param("publicReference") publicReference: string,
    @Param("disputeReference") disputeReference: string,
    @Body() input: AttachTontineDisputeEvidenceDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.attachDisputeEvidence(
      request.authentication.userId,
      publicReference,
      disputeReference,
      input,
    );
  }
  @Get(":publicReference/disputes/:disputeReference/evidence")
  disputeEvidence(
    @Param("publicReference") publicReference: string,
    @Param("disputeReference") disputeReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.listDisputeEvidence(
      request.authentication.userId,
      publicReference,
      disputeReference,
    );
  }
  @Get(":publicReference/disputes/:disputeReference/evidence/review")
  @RequireMfa()
  @RequirePermissions(TONTINE_PERMISSIONS.disputeResolve)
  reviewDisputeEvidence(
    @Param("publicReference") publicReference: string,
    @Param("disputeReference") disputeReference: string,
  ) {
    return this.tontines.listDisputeEvidenceForReview(publicReference, disputeReference);
  }
  @Post(":publicReference/start") start(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.start(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/decisions") decisions(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.listDecisions(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/lifecycle-proposals") proposeLifecycle(
    @Param("publicReference") publicReference: string,
    @Body() input: CreateLifecycleProposalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.proposeLifecycle(
      request.authentication.userId,
      publicReference,
      input.action,
      input.expiresAt,
    );
  }
  @Post(":publicReference/rotation-swap-proposals") proposeRotationSwap(
    @Param("publicReference") publicReference: string,
    @Body() input: CreateRotationSwapProposalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.proposeRotationSwap(request.authentication.userId, publicReference, input);
  }
  @Post(":publicReference/initial-rotation-proposals") proposeInitialRotation(
    @Param("publicReference") publicReference: string,
    @Body() input: CreateInitialRotationProposalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.proposeInitialRotation(
      request.authentication.userId,
      publicReference,
      input.memberHandles,
      input.expiresAt,
    );
  }
  @Post(":publicReference/initial-share-rotation-proposals") proposeInitialShareRotation(
    @Param("publicReference") publicReference: string,
    @Body() input: CreateInitialShareRotationProposalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.proposeInitialShareRotation(
      request.authentication.userId,
      publicReference,
      input.shareReferences,
      input.expiresAt,
    );
  }
  @Post(":publicReference/share-rotation-swap-proposals") proposeShareRotationSwap(
    @Param("publicReference") publicReference: string,
    @Body() input: CreateShareRotationSwapProposalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.proposeShareRotationSwap(
      request.authentication.userId,
      publicReference,
      input.shareReferences,
      input.expiresAt,
      input.reason,
    );
  }
  @Post(":publicReference/round-due-date-proposals") proposeRoundDueDate(
    @Param("publicReference") publicReference: string,
    @Body() input: CreateRoundDueDateProposalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.proposeRoundDueDate(
      request.authentication.userId,
      publicReference,
      input.roundNumber,
      input.newDueAt,
      input.expiresAt,
    );
  }
  @Post(":publicReference/decisions/:decisionReference/vote") vote(
    @Param("publicReference") publicReference: string,
    @Param("decisionReference") decisionReference: string,
    @Body() input: VoteTontineDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tontines.voteDecision(
      request.authentication.userId,
      publicReference,
      decisionReference,
      input.choice,
    );
  }
}
