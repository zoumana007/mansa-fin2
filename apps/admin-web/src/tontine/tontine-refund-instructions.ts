import type { ControlSession } from "../auth/control-session";
import type { RefundContext } from "./tontine-refund-mode";

export type RefundPhase = "COMPLIANCE" | "FRAUD";
export interface RefundInstruction {
  automaticReviewNotice?: { recordedAt: string; paymentStatus: "NOT_INFERRED" } | null;
  collectiveConsent?: {
    publicReference: string;
    status: "VOTING" | "APPROVED" | "REJECTED" | "EXPIRED";
    sourceRoundNumber: number;
    approvals: number;
    votesReceived: number;
    votesRequired: number;
    expiresAt: string;
    expired: boolean;
    fundsReleased: false;
    executionAvailable: false;
  } | null;
  publicReference: string;
  contributionReference: string;
  amount: string;
  currencyCode: string;
  reason: string;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  complianceReviewed: boolean;
  fraudReviewed: boolean;
  executionAvailable: false;
  readiness: "REFUND_EXECUTION_NOT_IMPLEMENTED";
}
export interface RefundAssessment {
  fundProtection?: {
    accountingBalance: string;
    committedToRounds: string;
    fundingShortfall: string;
    unattributedBalance: string;
    releaseAuthorized: false;
    authorizedReleasedAmount: null;
    protectionKind: "DERIVED_ROUND_COMMITMENTS_NOT_CENTRAL_HOLDS";
  };
  contributionReference: string;
  tontineReference: string;
  countryCode: string;
  environment: string;
  currencyCode: string;
  amounts: {
    principal: string;
    charged: string;
    feesAndTaxes: string;
    authorizedRefundAmount: null;
  };
  originalPaymentVerified: true;
  refundExecutionAvailable: false;
  requiresManualDecision: true;
  hasReceivedTurn: boolean;
  checks: { unresolvedDisputes: number; memberIncidents: number; priorRefundTransactions: number };
  blockers: string[];
}
export function canReviewRefundInstructions(session: ControlSession, phase: RefundPhase): boolean {
  return (
    ["COMPLIANCE", "FRAUD"].includes(phase) &&
    session.access.authenticated &&
    session.access.mfaVerified &&
    session.access.permissions.has(
      phase === "COMPLIANCE" ? "tontine.compliance.review" : "tontine.fraud.review",
    )
  );
}
function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Réponse remboursement invalide.");
  return value as Record<string, unknown>;
}
function amount(value: unknown): value is string {
  return typeof value === "string" && /^(0|[1-9]\d{0,18})$/.test(value);
}
export function parseRefundInstruction(value: unknown): RefundInstruction {
  const row = object(value);
  if (row.automaticReviewNotice !== undefined && row.automaticReviewNotice !== null) {
    const notice = object(row.automaticReviewNotice);
    if (
      notice.paymentStatus !== "NOT_INFERRED" ||
      typeof notice.recordedAt !== "string" ||
      !Number.isFinite(Date.parse(notice.recordedAt)) ||
      new Date(notice.recordedAt).toISOString() !== notice.recordedAt
    )
      throw new Error("Incident automatique incohérent.");
  }
  if (
    typeof row.publicReference !== "string" ||
    !/^tnrf_[a-f0-9]{32}$/.test(row.publicReference) ||
    typeof row.contributionReference !== "string" ||
    !/^[A-Za-z0-9_-]{3,50}$/.test(row.contributionReference) ||
    !amount(row.amount) ||
    row.amount === "0" ||
    typeof row.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(row.currencyCode) ||
    typeof row.reason !== "string" ||
    row.reason.trim().length < 3 ||
    row.reason.length > 500 ||
    !["PENDING_REVIEW", "APPROVED", "REJECTED"].includes(String(row.status)) ||
    typeof row.complianceReviewed !== "boolean" ||
    typeof row.fraudReviewed !== "boolean" ||
    row.executionAvailable !== false ||
    row.readiness !== "REFUND_EXECUTION_NOT_IMPLEMENTED" ||
    (row.status === "PENDING_REVIEW" && row.fraudReviewed) ||
    (row.status === "APPROVED" && (!row.complianceReviewed || !row.fraudReviewed)) ||
    (row.status === "REJECTED" && !row.complianceReviewed)
  )
    throw new Error("Instruction remboursement incohérente.");
  if (row.collectiveConsent !== undefined && row.collectiveConsent !== null) {
    const consent = object(row.collectiveConsent);
    if (
      row.status !== "APPROVED" ||
      typeof consent.publicReference !== "string" ||
      !/^tnd_[a-f0-9]{32}$/.test(consent.publicReference) ||
      typeof consent.status !== "string" ||
      !["VOTING", "APPROVED", "REJECTED", "EXPIRED"].includes(consent.status) ||
      typeof consent.sourceRoundNumber !== "number" ||
      !Number.isSafeInteger(consent.sourceRoundNumber) ||
      consent.sourceRoundNumber < 1 ||
      typeof consent.approvals !== "number" ||
      !Number.isSafeInteger(consent.approvals) ||
      consent.approvals < 0 ||
      typeof consent.votesReceived !== "number" ||
      !Number.isSafeInteger(consent.votesReceived) ||
      typeof consent.votesRequired !== "number" ||
      !Number.isSafeInteger(consent.votesRequired) ||
      consent.votesRequired < 1 ||
      consent.approvals > consent.votesReceived ||
      consent.votesReceived > consent.votesRequired ||
      typeof consent.expiresAt !== "string" ||
      !Number.isFinite(Date.parse(consent.expiresAt)) ||
      typeof consent.expired !== "boolean" ||
      consent.fundsReleased !== false ||
      consent.executionAvailable !== false ||
      (consent.status === "APPROVED" && consent.approvals !== consent.votesRequired) ||
      (consent.status === "REJECTED" &&
        (consent.votesReceived !== consent.votesRequired ||
          consent.approvals === consent.votesRequired)) ||
      (consent.status === "EXPIRED" && !consent.expired) ||
      (consent.expired && !["VOTING", "EXPIRED"].includes(consent.status))
    )
      throw new Error("Consentement collectif incohérent.");
  }
  return row as unknown as RefundInstruction;
}
export function parseRefundAssessment(value: unknown): RefundAssessment {
  const row = object(value),
    totals = object(row.amounts),
    checks = object(row.checks);
  if (
    typeof row.contributionReference !== "string" ||
    typeof row.tontineReference !== "string" ||
    typeof row.countryCode !== "string" ||
    typeof row.environment !== "string" ||
    typeof row.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(row.currencyCode) ||
    row.originalPaymentVerified !== true ||
    row.refundExecutionAvailable !== false ||
    row.requiresManualDecision !== true ||
    typeof row.hasReceivedTurn !== "boolean" ||
    !amount(totals.principal) ||
    totals.principal === "0" ||
    !amount(totals.charged) ||
    !amount(totals.feesAndTaxes) ||
    BigInt(totals.principal) + BigInt(totals.feesAndTaxes) !== BigInt(totals.charged) ||
    totals.authorizedRefundAmount !== null ||
    !Object.values(checks).every(
      (count) => typeof count === "number" && Number.isSafeInteger(count) && count >= 0,
    ) ||
    !["unresolvedDisputes", "memberIncidents", "priorRefundTransactions"].every(
      (key) => key in checks,
    ) ||
    !Array.isArray(row.blockers) ||
    !row.blockers.every((entry: unknown) => typeof entry === "string") ||
    !row.blockers.includes("REFUND_EXECUTION_NOT_IMPLEMENTED")
  )
    throw new Error("Vérification financière incohérente.");
  if (row.fundProtection !== undefined) {
    const funds = object(row.fundProtection);
    if (
      !["accountingBalance", "committedToRounds", "fundingShortfall", "unattributedBalance"].every(
        (key) => typeof funds[key] === "string" && /^(0|[1-9]\d{0,39})$/.test(funds[key]),
      ) ||
      funds.releaseAuthorized !== false ||
      funds.authorizedReleasedAmount !== null ||
      funds.protectionKind !== "DERIVED_ROUND_COMMITMENTS_NOT_CENTRAL_HOLDS"
    )
      throw new Error("Protection des fonds incohérente.");
    const balance = BigInt(String(funds.accountingBalance)),
      committed = BigInt(String(funds.committedToRounds));
    if (
      String(funds.fundingShortfall) !==
        (committed > balance ? committed - balance : 0n).toString() ||
      String(funds.unattributedBalance) !==
        (balance > committed ? balance - committed : 0n).toString()
    )
      throw new Error("Rapprochement des fonds incohérent.");
  }
  return row as unknown as RefundAssessment;
}
export function refundReviewAvailable(row: RefundInstruction, phase: RefundPhase): boolean {
  return (
    row.status === "PENDING_REVIEW" &&
    (phase === "COMPLIANCE"
      ? !row.complianceReviewed
      : row.complianceReviewed && !row.fraudReviewed)
  );
}
export function reconcileRefundInstruction(
  expected: RefundInstruction,
  actual: RefundInstruction,
): RefundInstruction {
  if (
    ["publicReference", "contributionReference", "amount", "currencyCode", "reason"].some(
      (key) => expected[key as keyof RefundInstruction] !== actual[key as keyof RefundInstruction],
    )
  )
    throw new Error("Instruction relue divergente.");
  return actual;
}
async function request(
  session: ControlSession,
  context: RefundContext,
  phase: RefundPhase,
  path: string,
  body: Record<string, string> | null,
  fetcher: typeof fetch,
): Promise<unknown> {
  if (!canReviewRefundInstructions(session, phase))
    throw new Error("Action remboursement non autorisée.");
  if (
    !/^tnt_[A-Za-z0-9_-]{1,100}$/.test(context.reference) ||
    !/^[A-Z]{2}$/.test(context.countryCode) ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment)
  )
    throw new Error("Contexte invalide.");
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
  const url = `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(context.reference)}/${path}`;
  const scope = { countryCode: context.countryCode, environment: context.environment };
  const response = await fetcher(body === null ? `${url}?${new URLSearchParams(scope)}` : url, {
    method: body === null ? "GET" : "POST",
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(body === null ? {} : { "content-type": "application/json" }),
    },
    ...(body === null ? {} : { body: JSON.stringify({ ...scope, ...body }) }),
  });
  if (!response.ok) throw new Error("Action refusée ou réponse non confirmée.");
  const value: unknown = await response.json();
  return value;
}
export async function readRefundAssessment(
  session: ControlSession,
  context: RefundContext,
  contribution: string,
  fetcher: typeof fetch = fetch,
) {
  if (!/^[A-Za-z0-9_-]{3,50}$/.test(contribution)) throw new Error("Cotisation invalide.");
  const row = parseRefundAssessment(
    await request(
      session,
      context,
      "COMPLIANCE",
      `contributions/${encodeURIComponent(contribution)}/refund-assessment`,
      null,
      fetcher,
    ),
  );
  if (
    row.contributionReference !== contribution ||
    row.tontineReference !== context.reference ||
    row.countryCode !== context.countryCode ||
    row.environment !== context.environment
  )
    throw new Error("Vérification hors contexte.");
  return row;
}
export async function readRefundInstruction(
  session: ControlSession,
  context: RefundContext,
  reference: string,
  phase: RefundPhase,
  fetcher: typeof fetch = fetch,
) {
  if (!/^tnrf_[a-f0-9]{32}$/.test(reference)) throw new Error("Instruction invalide.");
  const row = parseRefundInstruction(
    await request(
      session,
      context,
      phase,
      `refund-instructions/${reference}/${phase === "COMPLIANCE" ? "compliance" : "fraud"}`,
      null,
      fetcher,
    ),
  );
  if (row.publicReference !== reference) throw new Error("Instruction substituée.");
  return row;
}
export async function prepareRefundInstruction(
  session: ControlSession,
  context: RefundContext,
  contribution: string,
  input: { amount: string; note: string; idempotencyKey: string },
  fetcher: typeof fetch = fetch,
) {
  if (
    !/^[A-Za-z0-9_-]{3,50}$/.test(contribution) ||
    !amount(input.amount) ||
    input.amount === "0" ||
    input.note.trim().length < 3 ||
    input.note.length > 500 ||
    !/^[A-Za-z0-9_.-]{8,150}$/.test(input.idempotencyKey)
  )
    throw new Error("Demande invalide.");
  const row = parseRefundInstruction(
    await request(
      session,
      context,
      "COMPLIANCE",
      `contributions/${encodeURIComponent(contribution)}/refund-instructions`,
      { amount: input.amount, note: input.note.trim(), idempotencyKey: input.idempotencyKey },
      fetcher,
    ),
  );
  if (
    row.contributionReference !== contribution ||
    row.amount !== input.amount ||
    row.reason !== input.note.trim()
  )
    throw new Error("Demande substituée.");
  return row;
}
export async function reviewRefundInstruction(
  session: ControlSession,
  context: RefundContext,
  reference: string,
  phase: RefundPhase,
  choice: "APPROVE" | "REJECT",
  note: string,
  fetcher: typeof fetch = fetch,
) {
  if (
    !/^tnrf_[a-f0-9]{32}$/.test(reference) ||
    !["APPROVE", "REJECT"].includes(choice) ||
    note.trim().length < 3 ||
    note.length > 500
  )
    throw new Error("Décision invalide.");
  const row = parseRefundInstruction(
    await request(
      session,
      context,
      phase,
      `refund-instructions/${reference}/${phase === "COMPLIANCE" ? "compliance" : "fraud"}-review`,
      { choice, note: note.trim() },
      fetcher,
    ),
  );
  if (
    row.publicReference !== reference ||
    (choice === "REJECT" && row.status !== "REJECTED") ||
    (choice === "APPROVE" &&
      (row.status === "REJECTED" ||
        (phase === "COMPLIANCE" ? !row.complianceReviewed : row.status !== "APPROVED")))
  )
    throw new Error("Décision non confirmée.");
  return row;
}

export async function prepareAutomaticRefundInstruction(
  session: ControlSession,
  context: RefundContext,
  contribution: string,
  input: { note: string; idempotencyKey: string },
  fetcher: typeof fetch = fetch,
) {
  if (
    !/^[A-Za-z0-9_-]{3,50}$/.test(contribution) ||
    input.note.trim().length < 3 ||
    input.note.length > 500 ||
    !/^[A-Za-z0-9_.-]{8,150}$/.test(input.idempotencyKey)
  )
    throw new Error("Demande automatique invalide.");
  const row = parseRefundInstruction(
    await request(
      session,
      context,
      "COMPLIANCE",
      `contributions/${encodeURIComponent(contribution)}/automatic-refund-instructions`,
      { note: input.note.trim(), idempotencyKey: input.idempotencyKey },
      fetcher,
    ),
  );
  if (row.contributionReference !== contribution || row.reason !== input.note.trim())
    throw new Error("Demande automatique substituée.");
  return row;
}
