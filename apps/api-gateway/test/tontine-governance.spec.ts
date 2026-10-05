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
  assert.match(service, /contributions: \{ create: tontine\.members\.map/);
  assert.match(service, /amountDue: tontine\.contributionAmount/);
  assert.match(service, /data: \{ rotationPosition: index \+ 1 \}/);
  assert.match(service, /contributionSummary: \{ expected, confirmed, overdue \}/);
  assert.match(service, /Source wallet is unavailable for this contribution/);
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
  assert.match(service, /tontine\.member\.replacement_terms_accepted/);
  assert.match(controller, /replacement-decisions\/:decisionReference\/readiness/);
  assert.match(service, /replacementReadiness/);
  assert.match(service, /financialSettlementConfirmed: false/);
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
  assert.match(service, /beneficiaryMember\?\.status === "ACTIVE"/);
  assert.match(service, /ledgerEvidenceComplete/);
  assert.match(service, /ledgerTransactionId !== null/);
  assert.match(controller, /:publicReference\/metrics/);
  assert.match(service, /async metrics/);
  assert.match(service, /confirmedVolume/);
  assert.match(service, /lateContributionCount/);
  assert.match(controller, /:publicReference\/members/);
  assert.match(service, /memberRoster/);
  assert.match(service, /pendingExitRequestReference/);
  assert.match(service, /tontine\.invitation\.received/);
  assert.match(service, /tontine\.calendar\.activated/);
  assert.match(service, /"CANCEL_PENDING"/);
  assert.match(service, /Decision expiry must be in the future/);
});

void test("tontine decisions expire server-side", async () => {
  const processor = await readFile(new URL("tontine-decision.processor.ts", root), "utf8");
  assert.match(processor, /CronExpression\.EVERY_MINUTE/);
  assert.match(processor, /status: "EXPIRED"/);
});

void test("tontine invitations expire server-side", async () => {
  const processor = await readFile(new URL("tontine-invitation.processor.ts", root), "utf8");
  assert.match(processor, /CronExpression\.EVERY_MINUTE/);
  assert.match(processor, /status: "EXPIRED"/);
});

void test("tontine due-state processing is server scheduled", async () => {
  const processor = await readFile(new URL("tontine-contribution.processor.ts", root), "utf8");
  assert.match(processor, /CronExpression\.EVERY_MINUTE/);
  assert.match(processor, /"GRACE_PERIOD"/);
  assert.match(processor, /"LATE"/);
  assert.match(processor, /tontine-due-\$\{target\}/);
  assert.match(processor, /this\.notifications\.create/);
});
