import type { ClientSession } from "./client-session";
import { parseClientPayoutHistory, parseClientPayoutReceipt } from "./tontine-exact-display";
import {
  parseClientTontineRefunds,
  parseClientTontineRefundReceipt,
  type ClientTontineRefund,
} from "./tontine-refund-receipt";

export async function getClientTontineRefunds(
  session: ClientSession,
  group: string,
  fetcher?: Fetcher,
) {
  if (!/^tnt_[A-Za-z0-9_-]{1,96}$/.test(group)) throw new Error("Référence de tontine invalide.");
  return parseClientTontineRefunds(
    await request<unknown>(
      session,
      `${tontinePath(group)}/refunds/me`,
      "GET",
      undefined,
      fetcher,
      true,
    ),
  );
}
export async function getClientTontineRefundReceipt(
  session: ClientSession,
  group: string,
  expected: ClientTontineRefund,
  fetcher?: Fetcher,
) {
  if (
    !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(group) ||
    !/^tnrf_[A-Za-z0-9_-]{1,45}$/.test(expected.refundReference)
  )
    throw new Error("Référence de remboursement invalide.");
  return parseClientTontineRefundReceipt(
    await request<unknown>(
      session,
      `${tontinePath(group)}/refund-instructions/${encodeURIComponent(expected.refundReference)}/receipt`,
      "GET",
      undefined,
      fetcher,
      true,
    ),
    group,
    expected,
  );
}

export interface ClientTontineSummary {
  publicReference: string;
  name: string;
  status: string;
  currencyCode: string;
  contributionAmount: string;
  frequency: string;
  members: { role: string; status: string }[];
}

export interface ClientTontineDetail {
  publicReference: string;
  name: string;
  description: string | null;
  type: string;
  status: string;
  countryCode: string;
  currencyCode: string;
  contributionAmount: string;
  frequency: string;
  memberTargetCount: number;
  minMemberCount: number;
  startDate: string | null;
  visibility: string;
  rotationMethod: string;
  sharePolicy: ClientTontineSharePolicy | null;
  deathPolicy: ClientTontineDeathPolicy | null;
  governancePolicy: ClientTontineGovernancePolicy | null;
  members: {
    status: string;
    role: string;
    rotationPosition: number | null;
    user: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
  }[];
}

export interface ClientTontineSharePolicy {
  multipleIndividualPartsAllowed: boolean;
  coOwnedPartsAllowed: boolean;
  maxPartsPerMember: number;
}
export interface ClientTontineDeathPolicy {
  policy: "FAMILY_PROTECTION" | "SUCCESSION_RESPONSIBILITY" | "GROUP_CONTINUITY";
  contributionAfterDeath: "WAIVE" | "GROUP_SOLIDARITY" | "SUCCESSION_CONTINUES" | "REPLACEMENT";
  requireBeneficiary: boolean;
}
export interface ClientTontineGovernancePolicy {
  requireUnanimousAcceptance: boolean;
  creatorMayProposeChanges: boolean;
  memberApprovalRequiredForMaterialChanges: boolean;
}
export interface ClientTontineParticipationShare {
  publicReference: string;
  shareNumber: number;
  payoutMode: "INDIVIDUAL" | "SHARED";
  status: string;
  holders: {
    allocationBps: number;
    acceptedAt: string | null;
    member: {
      user: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
    };
  }[];
}
export interface ClientTontineMemberIncident {
  publicReference: string;
  type: "DEATH" | "INCAPACITY";
  status: string;
  reason: string;
  policySnapshot: unknown;
  reportedAt: string;
  member: {
    user: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
  };
}
export interface ClientTontineMemberIncidentEvidence {
  publicReference: string;
  secureDocumentReference: string;
  description: string | null;
  submittedAt: string;
}

export interface CreateClientTontineDraftInput {
  idempotencyKey?: string;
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
  sharePolicy?: Partial<ClientTontineSharePolicy>;
  deathPolicy?: Partial<ClientTontineDeathPolicy>;
  governancePolicy?: Partial<ClientTontineGovernancePolicy>;
}

export interface ClientTontineContributionQuote {
  contributionReference: string;
  sourceWalletId: string;
  currencyCode: string;
  dueAt: string;
  amountBase: string;
  feeAmount: string;
  taxAmount: string;
  totalAmount: string;
  paymentMethod: "MANSA_INTERNAL_TRANSFER";
  feeBreakdownAvailable: true;
  requiresExplicitConfirmation: true;
}

export interface ClientTontineContributionScheduleItem {
  publicReference: string;
  amountBase: string;
  feeAmount: string;
  taxAmount: string;
  amountDue: string;
  status: string;
  dueAt: string;
  confirmedAt: string | null;
  sourceWalletId: string | null;
  round: { roundNumber: number; opensAt: string; payoutStatus: string };
}

export interface ClientTontineRound {
  dueDateChangeEligible?: boolean;
  swapEligible?: boolean;
  roundNumber: number;
  opensAt: string;
  dueAt: string;
  graceEndsAt: string | null;
  expectedGrossAmount: string;
  confirmedGrossAmount: string;
  payoutStatus: string;
  beneficiaryMember: {
    user: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
  } | null;
  beneficiaryParticipationShare: {
    publicReference: string;
    payoutMode: string;
    holders: {
      allocationBps: number;
      member: {
        user: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
      };
    }[];
  } | null;
}
export interface ClientTontinePayout {
  allocationPolicy?: "EXACT_FRACTIONAL_V1";
  publicReference: string;
  status: string;
  paidAt: string | null;
  ledgerTransactionId: string | null;
  amounts: {
    gross: string;
    fee: string;
    tax: string;
    net: string;
    allocations: {
      memberId: string;
      allocationBps: number;
      amount: string;
      fractionalAtoms?: number;
    }[];
  };
  roundNumber: number;
  createdAt: string;
}
export interface ClientTontineReceipt {
  publicReference: string;
  status: string;
  currencyCode: string;
  countryCode: string;
  sourceSnapshot: {
    payoutReference: string;
    tontineReference: string;
    roundNumber: number;
    grossAmount: string;
    feeAmount: string;
    taxAmount: string;
    netAmount: string;
    amountReceived: string;
    allocationBps: number;
    allocationPolicy?: "LARGEST_REMAINDER_V1" | "EXACT_FRACTIONAL_V1";
    amountReceivedFractionalAtoms?: number;
    ledgerTransactionId: string;
    paidAt: string;
  };
}

export interface ClientTontineContributionInitiation {
  publicReference: string;
  amountDue: string;
  status: "INITIATED";
  dueAt: string;
  sourceWalletId: string | null;
  idempotencyKey: string | null;
}

export interface ClientTontineContributionSettlement {
  publicReference: string;
  amountDue: string;
  status: "CONFIRMED";
  confirmedAt: string;
}

export interface ClientTontineDecision {
  publicReference: string;
  type: string;
  status: string;
  expiresAt: string;
  createdAt: string;
}

export interface ClientTontineDecisionRecord extends ClientTontineDecision {
  payload: unknown;
  quorumRule: unknown;
  votes: { voterUserId: string; choice: string; createdAt: string }[];
  myVote: "APPROVE" | "REJECT" | "ABSTAIN" | null;
}

export interface ClientTontineExitRequest {
  publicReference: string;
  status: string;
  reason: string;
  requestedAt: string;
  resolvedAt: string | null;
  member: {
    user: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
  };
  assessmentSnapshot: unknown;
}

export interface ClientTontineTerms {
  tontineReference: string;
  name: string;
  termsVersion: string;
  contribution: { amount: string; currencyCode: string; frequency: string };
  startDate: string | null;
  rotationMethod: string;
  policies: {
    share: ClientTontineSharePolicy | null;
    death: ClientTontineDeathPolicy | null;
    governance: ClientTontineGovernancePolicy | null;
  };
  activeRule: {
    version: number;
    effectiveAt: string;
    frequencyRule: unknown;
    gracePeriodMinutes: number | null;
    latePolicyRef: string | null;
    replacementPolicyRef: string | null;
    payoutPolicyRef: string | null;
    policySnapshot: unknown;
  } | null;
  acceptance: { acceptedVersion: string | null; acceptedAt: string | null; current: boolean };
}

export interface ClientTontineStartReadiness {
  tontineReference: string;
  status: string;
  currencyCode: string;
  contributionAmount: string;
  activeMemberCount: number;
  minMemberCount: number;
  memberTargetCount: number;
  estimatedRoundCount: number;
  expectedGrossAmountPerRound: string;
  startDate: string | null;
  rotationMethod: string;
  pricing: {
    available: boolean;
    feeAmount: string | null;
    taxAmount: string | null;
    totalPerContribution: string | null;
    paymentMethod: "MANSA_INTERNAL_TRANSFER";
  };
  participationShares: { configuredCount: number; activeCount: number };
  requirements: {
    permittedStatus: boolean;
    minimumActiveMembersReached: boolean;
    startDateConfigured: boolean;
    rotationWorkflowReady: boolean;
    participationShareSchedulingReady: boolean;
    pricingAvailable: boolean;
    currentMemberConsentReady: boolean;
    currentMemberKycReady: boolean;
  };
  executable: false;
}

export interface ClientTontineDispute {
  publicReference: string;
  type: string;
  status: string;
  subjectReference: string | null;
  reason: string;
  openedAt: string;
  resolvedAt: string | null;
  openedBy: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
}
export interface ClientTontineDisputeEvidence {
  publicReference: string;
  description: string | null;
  submittedAt: string;
  financialDocument: {
    publicReference: string;
    documentType: string;
    status: string;
    issuedAt: string | null;
  };
}

export interface ClientTontineInvitation {
  publicReference: string;
  expiresAt: string;
  createdAt: string;
  tontine: {
    publicReference: string;
    name: string;
    countryCode: string;
    currencyCode: string;
    contributionAmount: string;
    frequency: string;
    startDate: string;
    rotationMethod: string;
  };
  invitedBy: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
}

export interface ClientSentTontineInvitation {
  publicReference: string;
  expiresAt: string;
  createdAt: string;
  recipient: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
}

type Fetcher = typeof fetch;
type Method = "GET" | "POST";

export class TontineRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "TontineRequestError";
  }
}

async function request<T>(
  session: ClientSession,
  path: string,
  method: Method = "GET",
  body?: unknown,
  fetcher: Fetcher = fetch,
  privateRead = false,
  idempotencyKey?: string,
): Promise<T> {
  if (privateRead) {
    const base = new URL(session.apiBaseUrl);
    if (
      (base.protocol !== "https:" &&
        !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname))) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    )
      throw new Error("Adresse API non sécurisée.");
  }
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method,
    ...(privateRead
      ? ({
          cache: "no-store",
          redirect: "error",
          credentials: "omit",
          signal: AbortSignal.timeout(30_000),
        } as const)
      : {}),
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(idempotencyKey === undefined ? {} : { "Idempotency-Key": idempotencyKey }),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    throw new TontineRequestError(
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "La tontine est indisponible.",
      response.status,
    );
  }
  return payload as T;
}

const tontinePath = (publicReference: string) =>
  `/v1/tontines/${encodeURIComponent(publicReference)}`;

export function listClientTontines(session: ClientSession, fetcher?: Fetcher) {
  return request<ClientTontineSummary[]>(session, "/v1/tontines/me", "GET", undefined, fetcher);
}

export function createClientTontineDraft(
  session: ClientSession,
  input: CreateClientTontineDraftInput,
  fetcher?: Fetcher,
) {
  return request<{ publicReference: string; status: string; createdAt: string }>(
    session,
    "/v1/tontines",
    "POST",
    input,
    fetcher,
  );
}

export function listClientTontineInvitations(session: ClientSession, fetcher?: Fetcher) {
  return request<ClientTontineInvitation[]>(
    session,
    "/v1/tontines/invitations/me",
    "GET",
    undefined,
    fetcher,
  );
}

export function listClientSentTontineInvitations(
  session: ClientSession,
  tontineReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientSentTontineInvitation[]>(
    session,
    `${tontinePath(tontineReference)}/invitations`,
    "GET",
    undefined,
    fetcher,
  );
}

export function getClientTontine(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineDetail>(
    session,
    tontinePath(publicReference),
    "GET",
    undefined,
    fetcher,
  );
}

export function listClientTontineParticipationShares(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineParticipationShare[]>(
    session,
    `${tontinePath(publicReference)}/participation-shares`,
    "GET",
    undefined,
    fetcher,
  );
}

export function getClientTontineParticipationShareCalendarPreview(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<{
    currencyCode: string;
    shareCount: number;
    grossAmountPerRound: string;
    contributionByMember: { memberId: string; amountBase: string }[];
  }>(
    session,
    `${tontinePath(publicReference)}/participation-shares/calendar-preview`,
    "GET",
    undefined,
    fetcher,
  );
}

export function createClientTontineParticipationShare(
  session: ClientSession,
  publicReference: string,
  input: {
    payoutMode: "INDIVIDUAL" | "SHARED";
    holderHandles: string[];
    allocationBps: number[];
    idempotencyKey?: string;
  },
  fetcher?: Fetcher,
) {
  return request<{
    publicReference: string;
    shareNumber: number;
    payoutMode: string;
    status: string;
  }>(session, `${tontinePath(publicReference)}/participation-shares`, "POST", input, fetcher);
}

export function acceptClientTontineParticipationShare(
  session: ClientSession,
  publicReference: string,
  shareReference: string,
  fetcher?: Fetcher,
) {
  return request<{ publicReference: string; status: string; accepted: true }>(
    session,
    `${tontinePath(publicReference)}/participation-shares/${encodeURIComponent(shareReference)}/accept`,
    "POST",
    {},
    fetcher,
  );
}

export function listClientTontineMemberIncidents(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineMemberIncident[]>(
    session,
    `${tontinePath(publicReference)}/member-incidents`,
    "GET",
    undefined,
    fetcher,
  );
}

export function reportClientTontineMemberIncident(
  session: ClientSession,
  publicReference: string,
  memberHandle: string,
  input: { type: "DEATH" | "INCAPACITY"; reason: string },
  fetcher?: Fetcher,
) {
  return request<
    Pick<ClientTontineMemberIncident, "publicReference" | "type" | "status" | "reportedAt">
  >(
    session,
    `${tontinePath(publicReference)}/members/${encodeURIComponent(memberHandle)}/incidents`,
    "POST",
    input,
    fetcher,
  );
}

export function listClientTontineMemberIncidentEvidence(
  session: ClientSession,
  publicReference: string,
  incidentReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineMemberIncidentEvidence[]>(
    session,
    `${tontinePath(publicReference)}/member-incidents/${encodeURIComponent(incidentReference)}/evidence`,
    "GET",
    undefined,
    fetcher,
  );
}

export function attachClientTontineMemberIncidentEvidence(
  session: ClientSession,
  publicReference: string,
  incidentReference: string,
  input: { secureDocumentReference: string; description?: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineMemberIncidentEvidence>(
    session,
    `${tontinePath(publicReference)}/member-incidents/${encodeURIComponent(incidentReference)}/evidence`,
    "POST",
    input,
    fetcher,
  );
}

export interface ClientTontineIncidentUpload {
  documentReference: string;
  uploadUrl: string;
  expiresAt: string;
  method: string;
  headers: Record<string, string>;
  status: string;
}
export function prepareClientTontineIncidentUpload(
  session: ClientSession,
  publicReference: string,
  incidentReference: string,
  input: { contentHash: string; contentType: string; byteSize: number },
  fetcher?: Fetcher,
) {
  return request<ClientTontineIncidentUpload>(
    session,
    `${tontinePath(publicReference)}/member-incidents/${encodeURIComponent(incidentReference)}/documents/upload`,
    "POST",
    input,
    fetcher,
  );
}
export function confirmClientTontineIncidentUpload(
  session: ClientSession,
  publicReference: string,
  incidentReference: string,
  documentReference: string,
  fetcher?: Fetcher,
) {
  return request<{ documentReference: string; status: "UPLOADED" | "ATTACHED" }>(
    session,
    `${tontinePath(publicReference)}/member-incidents/${encodeURIComponent(incidentReference)}/documents/${encodeURIComponent(documentReference)}/confirm`,
    "POST",
    {},
    fetcher,
  );
}

export function getClientTontineStartReadiness(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineStartReadiness>(
    session,
    `${tontinePath(publicReference)}/start-readiness`,
    "GET",
    undefined,
    fetcher,
  );
}

export function startClientTontine(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<{ publicReference: string; status: "ACTIVE"; startDate: string }>(
    session,
    `${tontinePath(publicReference)}/start`,
    "POST",
    {},
    fetcher,
  );
}

export function getClientTontineRounds(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineRound[]>(
    session,
    `${tontinePath(publicReference)}/rounds`,
    "GET",
    undefined,
    fetcher,
  );
}

export function getClientTontineDashboard(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/dashboard`,
    "GET",
    undefined,
    fetcher,
  );
}

export function getClientTontineMetrics(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/metrics`,
    "GET",
    undefined,
    fetcher,
  );
}

export function getClientTontineLateMembers(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<unknown[]>(
    session,
    `${tontinePath(publicReference)}/late-members`,
    "GET",
    undefined,
    fetcher,
  );
}

export function getClientTontineMembers(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<unknown[]>(
    session,
    `${tontinePath(publicReference)}/members`,
    "GET",
    undefined,
    fetcher,
  );
}

export function getClientTontineAudit(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<unknown[]>(
    session,
    `${tontinePath(publicReference)}/audit`,
    "GET",
    undefined,
    fetcher,
  );
}

export function getClientTontineContributionSchedule(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineContributionScheduleItem[]>(
    session,
    `${tontinePath(publicReference)}/contributions/me`,
    "GET",
    undefined,
    fetcher,
  );
}

export function quoteClientTontineContribution(
  session: ClientSession,
  contributionReference: string,
  sourceWalletId: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineContributionQuote>(
    session,
    `/v1/tontines/contributions/${encodeURIComponent(contributionReference)}/quote`,
    "POST",
    { sourceWalletId },
    fetcher,
  );
}

export function initiateClientTontineContribution(
  session: ClientSession,
  contributionReference: string,
  input: { sourceWalletId: string; idempotencyKey: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineContributionInitiation>(
    session,
    `/v1/tontines/contributions/${encodeURIComponent(contributionReference)}/initiate`,
    "POST",
    input,
    fetcher,
    false,
    input.idempotencyKey,
  );
}

export function settleClientTontineContribution(
  session: ClientSession,
  contributionReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineContributionSettlement>(
    session,
    `/v1/tontines/contributions/${encodeURIComponent(contributionReference)}/settle`,
    "POST",
    {},
    fetcher,
    false,
    `tontine-settle:${contributionReference}`,
  );
}

export function getClientTontineTerms(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineTerms>(
    session,
    `${tontinePath(publicReference)}/membership/terms`,
    "GET",
    undefined,
    fetcher,
  );
}

export function acceptClientTontineTerms(
  session: ClientSession,
  publicReference: string,
  termsVersion: string,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/membership/accept-terms`,
    "POST",
    { termsVersion },
    fetcher,
  );
}

export function refreshClientTontineKyc(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/membership/refresh-kyc`,
    "POST",
    {},
    fetcher,
  );
}

export function listClientTontineDecisions(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineDecisionRecord[]>(
    session,
    `${tontinePath(publicReference)}/decisions`,
    "GET",
    undefined,
    fetcher,
  );
}

export function voteClientTontineDecision(
  session: ClientSession,
  publicReference: string,
  decisionReference: string,
  choice: "APPROVE" | "REJECT" | "ABSTAIN",
  fetcher?: Fetcher,
) {
  return request<ClientTontineDecision>(
    session,
    `${tontinePath(publicReference)}/decisions/${encodeURIComponent(decisionReference)}/vote`,
    "POST",
    { choice },
    fetcher,
  );
}
export async function voteClientTontineRefundConsent(
  session: ClientSession,
  publicReference: string,
  decisionReference: string,
  input: { countryCode: string; environment: string; choice: "APPROVE" | "REJECT" | "ABSTAIN" },
  fetcher?: Fetcher,
) {
  const result = await request<unknown>(
    session,
    `${tontinePath(publicReference)}/refund-consents/${encodeURIComponent(decisionReference)}/votes`,
    "POST",
    input,
    fetcher,
  );
  if (
    typeof result !== "object" ||
    result === null ||
    !("publicReference" in result) ||
    result.publicReference !== decisionReference ||
    !("status" in result) ||
    typeof result.status !== "string" ||
    !["VOTING", "APPROVED", "REJECTED", "EXPIRED"].includes(result.status) ||
    !("executionAvailable" in result) ||
    result.executionAvailable !== false ||
    !("fundsReleased" in result) ||
    result.fundsReleased !== false
  )
    throw new Error("Le résultat du consentement doit être vérifié auprès du serveur.");
  return result;
}
export function previewClientTontineRefundConsent(
  session: ClientSession,
  reference: string,
  refundReference: string,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(reference)}/refund-instructions/${encodeURIComponent(refundReference)}/consent-preview`,
    "GET",
    undefined,
    fetcher,
  );
}
export function proposeClientTontineRefundConsent(
  session: ClientSession,
  reference: string,
  refundReference: string,
  input: { countryCode: string; environment: string; expiresAt: string },
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(reference)}/refund-instructions/${encodeURIComponent(refundReference)}/consent`,
    "POST",
    input,
    fetcher,
  );
}
export async function voteClientTontineRoundReplan(
  session: ClientSession,
  reference: string,
  decision: string,
  input: {
    countryCode: string;
    environment: string;
    choice: "APPROVE" | "REJECT" | "ABSTAIN";
    expectedSnapshotHash: string;
  },
  fetcher?: Fetcher,
) {
  const result = await request<unknown>(
    session,
    `${tontinePath(reference)}/refund-replans/${encodeURIComponent(decision)}/votes`,
    "POST",
    input,
    fetcher,
    true,
  );
  if (
    result === null ||
    typeof result !== "object" ||
    !("publicReference" in result) ||
    result.publicReference !== decision ||
    !("status" in result) ||
    !["VOTING", "APPROVED", "REJECTED", "EXPIRED"].includes(String(result.status)) ||
    !("executionAvailable" in result) ||
    result.executionAvailable !== false ||
    !("requiresNewPayoutReviews" in result) ||
    result.requiresNewPayoutReviews !== true ||
    !("payload" in result) ||
    result.payload === null ||
    typeof result.payload !== "object" ||
    !("snapshotHash" in result.payload) ||
    result.payload.snapshotHash !== input.expectedSnapshotHash
  )
    throw new Error("Le plan et le vote doivent être revérifiés auprès du serveur.");
  return result;
}

export function proposeClientTontineInitialRotation(
  session: ClientSession,
  publicReference: string,
  input: { memberHandles: string[]; expiresAt: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineDecision>(
    session,
    `${tontinePath(publicReference)}/initial-rotation-proposals`,
    "POST",
    input,
    fetcher,
  );
}

export function proposeClientTontineInitialShareRotation(
  session: ClientSession,
  publicReference: string,
  input: { shareReferences: string[]; expiresAt: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineDecision>(
    session,
    `${tontinePath(publicReference)}/initial-share-rotation-proposals`,
    "POST",
    input,
    fetcher,
  );
}
export function proposeClientTontineShareRotationSwap(
  session: ClientSession,
  publicReference: string,
  input: { shareReferences: string[]; expiresAt: string; reason: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineDecision>(
    session,
    `${tontinePath(publicReference)}/share-rotation-swap-proposals`,
    "POST",
    input,
    fetcher,
  );
}

export function proposeClientTontineLifecycle(
  session: ClientSession,
  publicReference: string,
  input: { action: "PAUSE" | "RESUME" | "CANCEL"; expiresAt: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineDecision>(
    session,
    `${tontinePath(publicReference)}/lifecycle-proposals`,
    "POST",
    input,
    fetcher,
  );
}

export function proposeClientTontineRotationSwap(
  session: ClientSession,
  publicReference: string,
  input: { firstMemberHandle: string; secondMemberHandle: string; expiresAt: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineDecision>(
    session,
    `${tontinePath(publicReference)}/rotation-swap-proposals`,
    "POST",
    input,
    fetcher,
  );
}

export function proposeClientTontineRoundDueDate(
  session: ClientSession,
  publicReference: string,
  input: { roundNumber: number; newDueAt: string; expiresAt: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineDecision>(
    session,
    `${tontinePath(publicReference)}/round-due-date-proposals`,
    "POST",
    input,
    fetcher,
  );
}

export function listClientTontineDisputes(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineDispute[]>(
    session,
    `${tontinePath(publicReference)}/disputes`,
    "GET",
    undefined,
    fetcher,
  );
}

export function openClientTontineDispute(
  session: ClientSession,
  publicReference: string,
  input: { type: string; reason: string; subjectReference?: string },
  fetcher?: Fetcher,
) {
  return request<
    Pick<
      ClientTontineDispute,
      "publicReference" | "type" | "status" | "subjectReference" | "openedAt"
    >
  >(session, `${tontinePath(publicReference)}/disputes`, "POST", input, fetcher);
}

export function listClientTontineDisputeEvidence(
  session: ClientSession,
  publicReference: string,
  disputeReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineDisputeEvidence[]>(
    session,
    `${tontinePath(publicReference)}/disputes/${encodeURIComponent(disputeReference)}/evidence`,
    "GET",
    undefined,
    fetcher,
  );
}

export function attachClientTontineDisputeEvidence(
  session: ClientSession,
  publicReference: string,
  disputeReference: string,
  input: { financialDocumentReference: string; description?: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineDisputeEvidence>(
    session,
    `${tontinePath(publicReference)}/disputes/${encodeURIComponent(disputeReference)}/evidence`,
    "POST",
    input,
    fetcher,
  );
}

export function listClientTontineExitRequests(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return request<ClientTontineExitRequest[]>(
    session,
    `${tontinePath(publicReference)}/membership/exit-requests`,
    "GET",
    undefined,
    fetcher,
  );
}

export function requestClientTontineExit(
  session: ClientSession,
  publicReference: string,
  reason: string,
  fetcher?: Fetcher,
) {
  return request<
    Pick<
      ClientTontineExitRequest,
      "publicReference" | "status" | "assessmentSnapshot" | "requestedAt"
    >
  >(
    session,
    `${tontinePath(publicReference)}/membership/exit-requests`,
    "POST",
    { reason },
    fetcher,
  );
}

export function cancelClientTontineExitRequest(
  session: ClientSession,
  publicReference: string,
  exitRequestReference: string,
  fetcher?: Fetcher,
) {
  return request<Pick<ClientTontineExitRequest, "publicReference" | "status" | "resolvedAt">>(
    session,
    `${tontinePath(publicReference)}/membership/exit-requests/${encodeURIComponent(exitRequestReference)}/cancel`,
    "POST",
    {},
    fetcher,
  );
}

export function proposeClientTontineReplacement(
  session: ClientSession,
  publicReference: string,
  exitRequestReference: string,
  input: { candidateHandle: string; expiresAt: string },
  fetcher?: Fetcher,
) {
  return request<ClientTontineDecision>(
    session,
    `${tontinePath(publicReference)}/membership/exit-requests/${encodeURIComponent(exitRequestReference)}/replacement-proposals`,
    "POST",
    input,
    fetcher,
  );
}

export function acceptClientTontineReplacement(
  session: ClientSession,
  publicReference: string,
  decisionReference: string,
  termsVersion: string,
  commitmentHash: string,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/replacement-decisions/${encodeURIComponent(decisionReference)}/accept`,
    "POST",
    { termsVersion, commitmentHash },
    fetcher,
  );
}

export function getClientTontineReplacementTerms(
  session: ClientSession,
  publicReference: string,
  decisionReference: string,
  fetcher?: Fetcher,
) {
  return request<
    ClientTontineTerms & {
      decisionReference: string;
      execution: string;
      commitmentHash: string;
      participationPreview: {
        shares: {
          publicReference: string;
          shareNumber: number;
          payoutMode: string;
          allocationBps: number;
        }[];
        obligations: {
          publicReference: string;
          roundNumber: number;
          amountBase: string;
          amountDue: string;
          dueAt: string;
        }[];
        benefits: {
          roundNumber: number;
          dueAt: string;
          opensAt: string;
          expectedGrossAmount: string;
          shareReference: string | null;
          allocationBps: number;
        }[];
        totalDue: string;
        executionGuaranteed: false;
      };
    }
  >(
    session,
    `${tontinePath(publicReference)}/replacement-decisions/${encodeURIComponent(decisionReference)}/terms`,
    "GET",
    undefined,
    fetcher,
  );
}
export function listClientTontineReplacementInvitations(session: ClientSession, fetcher?: Fetcher) {
  return request<{ decisionReference: string; tontineReference: string; name: string }[]>(
    session,
    "/v1/tontines/replacement-invitations/me",
    "GET",
    undefined,
    fetcher,
  );
}

export async function getClientTontineReplacementReadiness(
  session: ClientSession,
  publicReference: string,
  decisionReference: string,
  fetcher?: Fetcher,
) {
  const value = await request<unknown>(
    session,
    `${tontinePath(publicReference)}/replacement-decisions/${encodeURIComponent(decisionReference)}/readiness`,
    "GET",
    undefined,
    fetcher,
  );
  if (!validTontineReplacementReadiness(value))
    throw new Error("Les contrôles de remplacement reçus sont incomplets. Actualisez.");
  return value;
}
export interface ClientTontineReplacementReadiness {
  decisionStatus: string;
  executable: boolean;
  requirements: {
    collectiveApprovalRecorded: boolean;
    collectiveApprovalCurrent: boolean;
    exitRequestPending: boolean;
    participationUnchanged: boolean;
    candidateTermsAccepted: boolean;
    candidateKycEligible: boolean;
    unresolvedContributionCount: number;
    financialSettlementConfirmed: boolean;
    transferPolicyApproved: boolean;
    positionEvidenceComplete: boolean;
    manualReviewRequired: boolean;
  };
  financialAssessment: {
    confirmedContributionCount: number;
    verifiedContributionCount: number;
    confirmedContributionAmount: string;
    unresolvedContributionCount: number;
    unresolvedContributionAmount: string;
    overdueContributionAmount: string;
    futureContributionAmount: string;
    contributionsLedgerVerified: boolean;
    allContributionsConfirmed: boolean;
  };
  transferAssessment: {
    executable: boolean;
    manualReviewRequired: boolean;
    reasons: string[];
    contributionIds: string[];
    rounds: { id: string }[];
  } | null;
}
export function validTontineReplacementReadiness(
  value: unknown,
): value is ClientTontineReplacementReadiness {
  const record = (data: unknown): data is Record<string, unknown> =>
    typeof data === "object" && data !== null && !Array.isArray(data);
  const count = (data: unknown) =>
    typeof data === "number" && Number.isSafeInteger(data) && data >= 0;
  const strings = (data: unknown): data is string[] =>
    Array.isArray(data) && data.every((item: unknown) => typeof item === "string");
  if (
    !record(value) ||
    typeof value.decisionStatus !== "string" ||
    typeof value.executable !== "boolean" ||
    !record(value.requirements) ||
    !record(value.financialAssessment)
  )
    return false;
  const requirements = value.requirements;
  const financial = value.financialAssessment;
  if (
    ![
      "collectiveApprovalRecorded",
      "collectiveApprovalCurrent",
      "exitRequestPending",
      "participationUnchanged",
      "candidateTermsAccepted",
      "candidateKycEligible",
      "financialSettlementConfirmed",
      "transferPolicyApproved",
      "positionEvidenceComplete",
      "manualReviewRequired",
    ].every((key) => typeof requirements[key] === "boolean") ||
    !count(requirements.unresolvedContributionCount)
  )
    return false;
  if (
    ![
      "confirmedContributionCount",
      "verifiedContributionCount",
      "unresolvedContributionCount",
    ].every((key) => count(financial[key])) ||
    ![
      "confirmedContributionAmount",
      "unresolvedContributionAmount",
      "overdueContributionAmount",
      "futureContributionAmount",
    ].every((key) => typeof financial[key] === "string" && /^\d+$/.test(financial[key])) ||
    typeof financial.contributionsLedgerVerified !== "boolean" ||
    typeof financial.allContributionsConfirmed !== "boolean"
  )
    return false;
  const plan = value.transferAssessment;
  return (
    plan === null ||
    (record(plan) &&
      typeof plan.executable === "boolean" &&
      typeof plan.manualReviewRequired === "boolean" &&
      strings(plan.reasons) &&
      strings(plan.contributionIds) &&
      Array.isArray(plan.rounds) &&
      plan.rounds.every((round: unknown) => record(round) && typeof round.id === "string"))
  );
}
export function executeClientTontineReplacement(
  session: ClientSession,
  publicReference: string,
  decisionReference: string,
  fetcher?: Fetcher,
) {
  return request<
    | { decisionReference: string; status: "EXECUTED"; executedAt: string }
    | { decisionReference: string; status: "REQUIRES_MANUAL_REVIEW"; reviewReference: string }
  >(
    session,
    `${tontinePath(publicReference)}/replacement-decisions/${encodeURIComponent(decisionReference)}/execute`,
    "POST",
    {},
    fetcher,
  );
}
export function prepareClientTontinePayout(
  session: ClientSession,
  publicReference: string,
  roundNumber: number,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/rounds/${String(roundNumber)}/payout-prepare`,
    "POST",
    {},
    fetcher,
  );
}
export function executeClientTontinePayout(
  session: ClientSession,
  publicReference: string,
  roundNumber: number,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/rounds/${String(roundNumber)}/payout-execute`,
    "POST",
    {},
    fetcher,
  );
}
export async function getClientTontinePayoutHistory(
  session: ClientSession,
  publicReference: string,
  fetcher?: Fetcher,
) {
  return parseClientPayoutHistory(
    await request<unknown>(
      session,
      `${tontinePath(publicReference)}/payouts`,
      "GET",
      undefined,
      fetcher,
    ),
  );
}
export async function getClientTontinePayoutReceipt(
  session: ClientSession,
  publicReference: string,
  roundNumber: number,
  fetcher?: Fetcher,
) {
  return parseClientPayoutReceipt(
    await request<unknown>(
      session,
      `${tontinePath(publicReference)}/rounds/${String(roundNumber)}/payout-receipt`,
      "GET",
      undefined,
      fetcher,
    ),
    publicReference,
    roundNumber,
  );
}

export function getClientTontinePayoutReadiness(
  session: ClientSession,
  publicReference: string,
  roundNumber: number,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/rounds/${encodeURIComponent(String(roundNumber))}/payout-readiness`,
    "GET",
    undefined,
    fetcher,
  );
}

export function requestClientTontinePayoutReview(
  session: ClientSession,
  publicReference: string,
  roundNumber: number,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/rounds/${encodeURIComponent(String(roundNumber))}/payout-review`,
    "POST",
    {},
    fetcher,
  );
}

export function getClientTontineRoundReconciliation(
  session: ClientSession,
  publicReference: string,
  roundNumber: number,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/rounds/${encodeURIComponent(String(roundNumber))}/reconciliation`,
    "GET",
    undefined,
    fetcher,
  );
}

export function acceptClientTontineInvitation(
  session: ClientSession,
  invitationReference: string,
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `/v1/tontines/invitations/${encodeURIComponent(invitationReference)}/accept`,
    "POST",
    {},
    fetcher,
  );
}

export function inviteClientTontineMember(
  session: ClientSession,
  publicReference: string,
  input: { recipientHandle: string; expiresAt: string },
  fetcher?: Fetcher,
) {
  return request<unknown>(
    session,
    `${tontinePath(publicReference)}/invitations`,
    "POST",
    input,
    fetcher,
  );
}

export function revokeClientTontineInvitation(
  session: ClientSession,
  tontineReference: string,
  invitationReference: string,
  fetcher?: Fetcher,
) {
  return request<{ publicReference: string; status: "REVOKED"; revokedAt: string }>(
    session,
    `${tontinePath(tontineReference)}/invitations/${encodeURIComponent(invitationReference)}/revoke`,
    "POST",
    {},
    fetcher,
  );
}
