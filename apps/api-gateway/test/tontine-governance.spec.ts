import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const root = new URL("../src/tontine/", import.meta.url);

void test("tontine lifecycle is governed by member decisions, not direct creator routes", async () => {
  const [controller, service] = await Promise.all([
    readFile(new URL("tontine.controller.ts", root), "utf8"),
    readFile(new URL("tontine.service.ts", root), "utf8"),
  ]);
  assert.match(controller, /lifecycle-proposals/);
  assert.match(controller, /decisions\/:decisionReference\/vote/);
  assert.doesNotMatch(controller, /@Post\(":publicReference\/pause"\)/);
  assert.doesNotMatch(controller, /@Post\(":publicReference\/resume"\)/);
  assert.match(service, /UNANIMOUS_ACTIVE_MEMBERS/);
  assert.match(service, /quorumVoters\(decision\.quorumRule\)/);
  assert.match(service, /An equivalent lifecycle proposal is already open/);
  assert.match(service, /tontineDecisionVote\.upsert/);
  assert.match(service, /this\.notifications\.createWithClient/);
  assert.match(service, /status: "EXECUTED"/);
  assert.match(service, /Tontine start date must be in the future/);
  assert.doesNotMatch(service, /startDate \?\? new Date\(\)/);
  assert.match(service, /contributions: \{\s+create: obligations\.map/);
  assert.match(service, /amountDue: member\.amountBase/);
  assert.match(
    service,
    /const pricing = await this\.resolveContributionPricing\(\s*tontine\.contributionAmount/,
  );
  assert.match(service, /pricingContextHash/);
  assert.match(service, /Tontine rule version is unavailable for activation/);
  assert.match(service, /tontineRuleVersion\.update/);
  assert.match(service, /const activationClaim = await database\.tontine\.updateMany/);
  assert.match(service, /status: "PENDING_CONFIGURATION"/);
  assert.match(service, /Tontine activation was already claimed/);
  assert.match(service, /data: \{ rotationPosition: sharePlan === null \? index \+ 1 : null \}/);
  assert.match(service, /contributionSummary: \{ expected, confirmed, overdue \}/);
  assert.match(service, /Source wallet is unavailable for this contribution/);
  assert.match(controller, /contributions\/:contributionReference\/quote/);
  assert.match(service, /async quoteContribution/);
  assert.match(service, /feeBreakdownAvailable: true/);
  assert.match(service, /pricingSnapshot:/);
  assert.match(service, /contributionPricingSnapshot\(contribution\.pricingSnapshot\)/);
  assert.match(service, /Contribution pricing evidence is inconsistent/);
  assert.match(service, /requiresExplicitConfirmation: true/);
  assert.match(service, /Contribution cannot be quoted from its current state/);
  assert.match(service, /status: "INITIATED"/);
  assert.match(service, /subtype: "TONTINE_COLLECTION"/);
  assert.match(service, /action: "ledger\.account\.create"/);
  assert.match(service, /collectionLedgerAccountId: collectionLedgerAccount\.id/);
  assert.match(service, /Tontine pricing is not transactionally available/);
  assert.match(service, /allowedPaymentMethods: \{ has: "MANSA_INTERNAL_TRANSFER" \}/);
  assert.match(service, /financialRailConfirmed: false/);
  assert.match(service, /beneficiaryKycEligible/);
  assert.match(service, /contributionDueTime: input\.contributionDueTime/);
  assert.match(service, /graceEndsAt/);
  assert.match(service, /tontine\.contribution\.confirm/);
  assert.match(service, /tontine\.decision\.vote/);
  assert.match(service, /Tontine audit is unavailable/);
  assert.match(service, /tontine\.member\.exit_requested/);
  assert.match(service, /obligations restent en vigueur/);
  assert.match(service, /assessmentSnapshot/);
  assert.match(service, /requiresReplacementReview/);
  assert.match(controller, /membership\/exit-requests/);
  assert.match(controller, /invitations\/me/);
  assert.match(service, /pendingInvitations/);
  assert.match(
    service,
    /recipientUserId: userId,\s+status: "PENDING",\s+expiresAt: \{ gt: new Date\(\) \}/,
  );
  assert.match(controller, /invitations\/:invitationReference\/revoke/);
  assert.match(controller, /:publicReference\/invitations/);
  assert.match(service, /async sentInvitations/);
  assert.match(service, /Tontine invitations are unavailable/);
  assert.match(
    service,
    /tontineId: tontine\.id,\s+status: "PENDING",\s+expiresAt: \{ gt: new Date\(\) \}/,
  );
  assert.match(service, /async revokeInvitation/);
  assert.match(service, /tontine\.invitation\.revoked/);
  assert.match(service, /status: "REMOVED"/);
  assert.match(controller, /start-readiness/);
  assert.match(service, /async startReadiness/);
  assert.match(service, /expectedGrossAmountPerRound/);
  assert.match(service, /pricingAvailable: pricing\.available/);
  assert.match(service, /rotationWorkflowReady/);
  assert.match(service, /listExitRequests/);
  assert.match(service, /cancelExitRequest/);
  assert.match(service, /exit_request_cancelled/);
  assert.match(service, /Son adhésion et ses obligations restent inchangées/);
  assert.match(controller, /replacement-proposals/);
  assert.match(service, /MEMBER_REPLACEMENT/);
  assert.match(service, /Replacement candidate is not KYC eligible/);
  assert.match(service, /REQUIRES_CANDIDATE_ACCEPTANCE_AND_FINANCIAL_SETTLEMENT/);
  assert.match(service, /executable: false/);
  assert.match(controller, /replacement-decisions/);
  assert.match(service, /acceptReplacement/);
  assert.match(service, /REPLACEMENT_PENDING/);
  assert.match(service, /Replacement terms version does not match the tontine/);
  assert.match(service, /Replacement decision was already finalized/);
  assert.match(service, /tontine\.member\.replacement_terms_accepted/);
  assert.match(controller, /replacement-decisions\/:decisionReference\/readiness/);
  assert.match(service, /replacementReadiness/);
  assert.match(service, /financialSettlementConfirmed: transferAssessment\?\.executable === true/);
  assert.match(service, /replacementApprovalCurrentWithClient/);
  assert.match(service, /FUTURE_UNSTARTED_V1/);
  assert.match(controller, /replacement-decisions\/:decisionReference\/execute/);
  assert.match(service, /unresolvedContributionCount/);
  assert.match(controller, /late-members/);
  assert.match(service, /lateMembers/);
  assert.match(service, /requiresManualPolicyReview: true/);
  assert.match(service, /automaticPenaltyApplied: false/);
  assert.match(controller, /payout-review/);
  assert.match(service, /requestPayoutReview/);
  assert.match(service, /tontine\.payout\.review_requested/);
  assert.match(service, /complianceFraudApproved: false/);
  assert.match(service, /Payout preconditions are not satisfied/);
  assert.match(controller, /membership\/accept-terms/);
  assert.match(service, /acceptMembershipTerms/);
  assert.match(service, /tontine\.member\.terms_accepted/);
  assert.match(service, /Tontine terms must be accepted before KYC activation/);
  assert.match(controller, /membership\/terms/);
  assert.match(service, /membershipTerms/);
  assert.match(service, /replacementPolicyRef/);
  assert.match(service, /acceptedVersion/);
  assert.match(controller, /rounds\/:roundNumber\/reconciliation/);
  assert.match(service, /reconcileRound/);
  assert.match(service, /aggregateMatchesConfirmedContributions/);
  assert.match(service, /ledgerEvidenceComplete/);
  assert.match(service, /distributionExecuted: false/);
  assert.match(controller, /:publicReference\/disputes/);
  assert.match(service, /openDispute/);
  assert.match(service, /Tontine dispute type is invalid/);
  assert.match(service, /tontine\.dispute\.opened/);
  assert.match(service, /Les écritures historiques restent inchangées/);
  assert.match(service, /member: \{ userId, status: "ACTIVE" \}/);
  assert.match(service, /assessTontineBeneficiaries\(round, now\)/);
  assert.match(service, /ledgerEvidenceComplete/);
  assert.match(service, /ledgerTransactionId !== null/);
  assert.match(controller, /:publicReference\/metrics/);
  assert.match(service, /async metrics/);
  assert.match(service, /confirmedVolume/);
  assert.match(service, /lateContributionCount/);
  assert.match(controller, /rotation-swap-proposals/);
  assert.match(service, /proposeRotationSwap/);
  assert.match(service, /ROTATION_SWAP/);
  assert.match(service, /Only two future undistributed turns can be swapped/);
  assert.match(service, /tontine\.rotation\.swap_executed/);
  assert.match(service, /Rotation swap decision was already finalized/);
  assert.match(controller, /round-due-date-proposals/);
  assert.match(service, /proposeRoundDueDate/);
  assert.match(service, /ROUND_DUE_DATE_CHANGE/);
  assert.match(service, /New due date must preserve round chronology/);
  assert.match(service, /tontine\.round\.due_date_change_executed/);
  assert.match(service, /randomizeBeforeStart/);
  assert.match(service, /randomInt/);
  assert.match(service, /RANDOMIZED_BEFORE_START/);
  assert.match(service, /rotationUserIds/);
  assert.match(controller, /initial-rotation-proposals/);
  assert.match(service, /proposeInitialRotation/);
  assert.match(service, /INITIAL_ROTATION/);
  assert.match(service, /Initial rotation must include every active member exactly once/);
  assert.match(service, /An approved complete initial rotation is required before activation/);
  assert.match(service, /Initial rotation decision was already finalized/);
  assert.match(service, /Lifecycle decision was already finalized or expired/);
  assert.match(service, /expiresAt: \{ gt: new Date\(\) \}/);
  assert.match(service, /tontine\.initial_rotation\.approved/);
  assert.match(controller, /:publicReference\/members/);
  assert.match(service, /memberRoster/);
  assert.match(service, /pendingExitRequestReference/);
  assert.match(service, /tontine\.invitation\.received/);
  assert.match(service, /Invitation is no longer pending or has expired/);
  assert.match(service, /expiresAt: \{ gt: acceptedAt \}/);
  assert.match(service, /update: \{\s+publicReference: `tni_\$\{randomUUID\(\)\.replaceAll/);
  assert.match(service, /status: \{ not: "REMOVED" \}/);
  assert.doesNotMatch(service, /members: \{\s*some: \{\s*userId\s*\},?\s*\}/);
  assert.match(service, /tontine\.calendar\.activated/);
  assert.match(service, /"CANCEL_PENDING"/);
  assert.match(service, /Decision expiry must be in the future/);
});

void test("tontine decisions expire server-side", async () => {
  const processor = await readFile(new URL("tontine-decision.processor.ts", root), "utf8");
  assert.match(processor, /CronExpression\.EVERY_MINUTE/);
  assert.match(processor, /status: "EXPIRED"/);
});

void test("tontine dispute transitions require a dedicated internal permission", async () => {
  const [controller, permissions] = await Promise.all([
    readFile(new URL("tontine.controller.ts", root), "utf8"),
    readFile(new URL("permissions.ts", root), "utf8"),
  ]);
  assert.match(controller, /disputes\/:disputeReference\/review/);
  assert.match(controller, /RequireMfa\(\)/);
  assert.match(controller, /TONTINE_PERMISSIONS\.disputeResolve/);
  assert.match(permissions, /tontine\.admin\.resolve_dispute/);
  assert.match(permissions, /tontine\.compliance\.review/);
  assert.match(permissions, /tontine\.fraud\.review/);
});

void test("tontine invitations expire server-side", async () => {
  const processor = await readFile(new URL("tontine-invitation.processor.ts", root), "utf8");
  assert.match(processor, /CronExpression\.EVERY_MINUTE/);
  assert.match(processor, /status: "EXPIRED"/);
  assert.match(processor, /tontineMember\.updateMany/);
  assert.match(processor, /tontine\.invitation\.expired/);
});

void test("tontine due-state processing is server scheduled", async () => {
  const processor = await readFile(new URL("tontine-contribution.processor.ts", root), "utf8");
  assert.match(processor, /CronExpression\.EVERY_MINUTE/);
  assert.match(processor, /"GRACE_PERIOD"/);
  assert.match(processor, /"LATE"/);
  assert.match(processor, /tontine-due-\$\{target\}/);
  assert.match(processor, /this\.notifications\.create/);
  assert.match(processor, /sendUpcomingContributionReminders/);
  assert.match(processor, /tontine-upcoming-\$\{current\.publicReference\}/);
  assert.match(processor, /tontineContribution\.findFirst/);
  assert.match(processor, /this\.notifications\.createWithClient/);
  assert.match(processor, /reminderWindowEndsAt/);
});
