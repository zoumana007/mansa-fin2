import type { ControlSession } from "../auth/control-session";
import type { RefundContext } from "./tontine-refund-mode";
import type { RoundReplanDecision } from "./tontine-round-replan";
export type DeferredPhase = "COMPLIANCE" | "FRAUD" | "EXECUTION";
const permissions = {
  COMPLIANCE: "tontine.compliance.review",
  FRAUD: "tontine.fraud.review",
  EXECUTION: "tontine.round.replan.apply",
} as const;
export interface DeferredApplication {
  publicReference: string;
  decisionReference: string;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "APPLIED";
  roundNumber: number;
  previousDueAt: string;
  newDueAt: string;
  previousGraceEndsAt: string | null;
  newGraceEndsAt: string | null;
  snapshotHash: string;
  complianceReviewed: boolean;
  fraudReviewed: boolean;
  appliedAt: string | null;
  moneyMoved: false;
  payoutStillBlocked: true;
}
export type DeferredIntent =
  | { kind: "prepare"; plan: RoundReplanDecision }
  | { kind: "review"; proof: DeferredApplication; phase: "COMPLIANCE" | "FRAUD"; approve: boolean }
  | { kind: "apply"; proof: DeferredApplication };

/** A GET is not confirmation unless it proves the original operation on the same dossier. */
export function deferredIntentConfirmed(
  intent: DeferredIntent,
  result: DeferredApplication | null,
) {
  if (result === null) return false;
  const checked = parseDeferredApplication(result);
  if (intent.kind === "prepare")
    return (
      intent.plan.payload.mode === "DEFER" &&
      checked.decisionReference === intent.plan.publicReference &&
      checked.roundNumber === intent.plan.payload.roundNumber &&
      checked.previousDueAt === intent.plan.payload.previousDueAt &&
      checked.newDueAt === intent.plan.payload.newDueAt
    );
  const original = parseDeferredApplication(intent.proof);
  if (
    checked.publicReference !== original.publicReference ||
    checked.decisionReference !== original.decisionReference ||
    checked.snapshotHash !== original.snapshotHash ||
    checked.roundNumber !== original.roundNumber ||
    checked.previousDueAt !== original.previousDueAt ||
    checked.newDueAt !== original.newDueAt ||
    checked.previousGraceEndsAt !== original.previousGraceEndsAt ||
    checked.newGraceEndsAt !== original.newGraceEndsAt
  )
    return false;
  if (intent.kind === "apply") return checked.status === "APPLIED";
  if (!intent.approve)
    return (
      checked.status === "REJECTED" &&
      (intent.phase === "COMPLIANCE" ? checked.complianceReviewed : checked.fraudReviewed)
    );
  return (
    checked.status !== "REJECTED" &&
    (intent.phase === "COMPLIANCE" ? checked.complianceReviewed : checked.fraudReviewed)
  );
}
export function canReadDeferredApplication(session: ControlSession, phase: DeferredPhase) {
  return (
    session.access.authenticated &&
    session.access.mfaVerified &&
    session.access.permissions.has(permissions[phase])
  );
}
export function parseDeferredApplication(value: unknown): DeferredApplication {
  if (value === null || typeof value !== "object") throw new Error("Preuve de report invalide.");
  const row = value as Omit<DeferredApplication, "moneyMoved" | "payoutStillBlocked"> & {
    moneyMoved: unknown;
    payoutStillBlocked: unknown;
  };
  if (
    !/^tnda_[A-Za-z0-9_-]{1,45}$/.test(row.publicReference) ||
    !/^tnd_[A-Za-z0-9_-]{1,45}$/.test(row.decisionReference) ||
    !["PENDING_REVIEW", "APPROVED", "REJECTED", "APPLIED"].includes(row.status) ||
    !Number.isSafeInteger(row.roundNumber) ||
    row.roundNumber < 1 ||
    !/^[a-f0-9]{64}$/.test(row.snapshotHash) ||
    ![row.previousDueAt, row.newDueAt].every(
      (date) => typeof date === "string" && Number.isFinite(Date.parse(date)),
    ) ||
    Date.parse(row.newDueAt) <= Date.parse(row.previousDueAt) ||
    typeof row.complianceReviewed !== "boolean" ||
    typeof row.fraudReviewed !== "boolean" ||
    (row.fraudReviewed && !row.complianceReviewed) ||
    (["APPROVED", "APPLIED"].includes(row.status) &&
      (!row.complianceReviewed || !row.fraudReviewed)) ||
    (row.status === "APPLIED"
      ? typeof row.appliedAt !== "string" || !Number.isFinite(Date.parse(row.appliedAt))
      : row.appliedAt !== null) ||
    row.moneyMoved !== false ||
    row.payoutStillBlocked !== true
  )
    throw new Error("Preuve de report incohérente.");
  if (
    row.previousGraceEndsAt === null
      ? row.newGraceEndsAt !== null
      : typeof row.previousGraceEndsAt !== "string" ||
        typeof row.newGraceEndsAt !== "string" ||
        !Number.isFinite(Date.parse(row.previousGraceEndsAt)) ||
        !Number.isFinite(Date.parse(row.newGraceEndsAt)) ||
        Date.parse(row.previousGraceEndsAt) < Date.parse(row.previousDueAt) ||
        Date.parse(row.newGraceEndsAt) - Date.parse(row.newDueAt) !==
          Date.parse(row.previousGraceEndsAt) - Date.parse(row.previousDueAt)
  )
    throw new Error("Délai de grâce différent.");
  return { ...row, moneyMoved: false, payoutStillBlocked: true };
}
function deferredRoot(session: ControlSession, context: RefundContext, phase: DeferredPhase) {
  if (
    !canReadDeferredApplication(session, phase) ||
    !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(context.reference) ||
    !/^[A-Z]{2}$/.test(context.countryCode) ||
    typeof context.environment !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment)
  )
    throw new Error("Contexte ou permission invalide.");
  const base = new URL(session.apiBaseUrl);
  if (
    (base.protocol !== "https:" &&
      !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname))) ||
    base.username ||
    base.password ||
    base.hash ||
    base.search
  )
    throw new Error("Adresse API non sécurisée.");
  return `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(context.reference)}`;
}
export async function readDeferredForDecision(
  session: ControlSession,
  context: RefundContext,
  decisionReference: string,
  fetcher: typeof fetch = fetch,
) {
  const root = deferredRoot(session, context, "COMPLIANCE");
  if (!/^tnd_[A-Za-z0-9_-]{1,45}$/.test(decisionReference))
    throw new Error("Référence du consentement invalide.");
  const response = await fetcher(
    `${root}/refund-replans/${encodeURIComponent(decisionReference)}/deferred-application?${new URLSearchParams({ countryCode: context.countryCode, environment: context.environment })}`,
    {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
      headers: { authorization: `Bearer ${session.accessToken}` },
    },
  );
  if (!response.ok) throw new Error("Préparation non rapprochée.");
  const raw: unknown = await response.json();
  if (raw === null) return null;
  const result = parseDeferredApplication(raw);
  if (result.decisionReference !== decisionReference)
    throw new Error("Dossier de report substitué.");
  return result;
}
type Action =
  | "read"
  | { kind: "prepare"; decisionReference: string; expectedSnapshotHash: string; note: string }
  | { kind: "review" | "apply"; expectedSnapshotHash: string; note: string; approve?: boolean };
export async function requestDeferredApplication(
  session: ControlSession,
  context: RefundContext,
  application: string,
  phase: DeferredPhase,
  action: Action = "read",
  fetcher: typeof fetch = fetch,
) {
  const root = deferredRoot(session, context, phase);
  const post = action !== "read";
  if (
    post &&
    (action.note.trim().length < 3 ||
      action.note.length > 500 ||
      !/^[a-f0-9]{64}$/.test(action.expectedSnapshotHash) ||
      (action.kind === "prepare" &&
        (phase !== "COMPLIANCE" || !/^tnd_[A-Za-z0-9_-]{1,45}$/.test(action.decisionReference))) ||
      (action.kind === "review" &&
        (phase === "EXECUTION" || typeof action.approve !== "boolean")) ||
      (action.kind === "apply" && phase !== "EXECUTION"))
  )
    throw new Error("Décision de report invalide.");
  if (!(post && action.kind === "prepare") && !/^tnda_[A-Za-z0-9_-]{1,45}$/.test(application))
    throw new Error("Référence du report invalide.");
  const endpoint =
    post && action.kind === "prepare"
      ? `refund-replans/${encodeURIComponent(action.decisionReference)}/deferred-application`
      : `deferred-applications/${encodeURIComponent(application)}/${post ? (action.kind === "apply" ? "apply" : `${phase.toLowerCase()}-review`) : phase.toLowerCase()}`;
  const response = await fetcher(
    `${root}/${endpoint}${post ? "" : `?${new URLSearchParams({ countryCode: context.countryCode, environment: context.environment })}`}`,
    {
      method: post ? "POST" : "GET",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(post ? { "content-type": "application/json" } : {}),
      },
      ...(post
        ? {
            body: JSON.stringify({
              countryCode: context.countryCode,
              environment: context.environment,
              expectedSnapshotHash: action.expectedSnapshotHash,
              note: action.note.trim(),
              ...(action.kind === "review" ? { approve: action.approve } : {}),
            }),
          }
        : {}),
    },
  );
  if (!response.ok) throw new Error("Report inaccessible ou décision refusée.");
  const result = parseDeferredApplication(await response.json());
  if (
    (post && action.kind === "prepare"
      ? result.decisionReference !== action.decisionReference
      : result.publicReference !== application) ||
    (post && action.kind !== "prepare" && result.snapshotHash !== action.expectedSnapshotHash)
  )
    throw new Error("Preuve de report substituée.");
  return result;
}
