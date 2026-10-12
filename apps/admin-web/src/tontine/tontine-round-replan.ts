import type { ControlSession } from "../auth/control-session";
import { canConfigureRefundMode, type RefundContext } from "./tontine-refund-mode";
export interface RoundReplanPreview {
  version: 1;
  roundNumber: number;
  countryCode: string;
  environment: string;
  currencyCode: string;
  originalGross: string;
  remainingGross: string;
  refundedPrincipal: string;
  previousDueAt: string;
  evidenceHash: string;
  executionAvailable: false;
  requiresNewPayoutReviews: true;
}
export interface RoundReplanDecision {
  publicReference: string;
  status: "VOTING" | "APPROVED" | "REJECTED" | "EXPIRED" | "EXECUTED";
  expiresAt: string;
  payload: Omit<RoundReplanPreview, "executionAvailable" | "requiresNewPayoutReviews"> & {
    mode: "DEFER" | "REDUCED_PAYOUT";
    newDueAt: string | null;
    reason: string;
    snapshotHash: string;
  };
  executionAvailable: false;
  requiresNewPayoutReviews: true;
}
export function parseRoundReplanPreview(value: unknown): RoundReplanPreview {
  if (value === null || typeof value !== "object") throw new Error("Preuves du tour invalides.");
  const row = value as Omit<
    RoundReplanPreview,
    "version" | "executionAvailable" | "requiresNewPayoutReviews"
  > & {
    version: unknown;
    executionAvailable: unknown;
    requiresNewPayoutReviews: unknown;
  };
  if (
    row.version !== 1 ||
    !Number.isSafeInteger(row.roundNumber) ||
    row.roundNumber < 1 ||
    typeof row.countryCode !== "string" ||
    !/^[A-Z]{2}$/.test(row.countryCode) ||
    !/^[A-Z]{3}$/.test(row.currencyCode) ||
    typeof row.environment !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(row.environment) ||
    !/^[a-f0-9]{64}$/.test(row.evidenceHash) ||
    ![row.originalGross, row.remainingGross, row.refundedPrincipal].every(
      (item) => typeof item === "string" && /^[1-9]\d{0,18}$/.test(item),
    ) ||
    BigInt(row.originalGross) !== BigInt(row.remainingGross) + BigInt(row.refundedPrincipal) ||
    typeof row.previousDueAt !== "string" ||
    !Number.isFinite(Date.parse(row.previousDueAt)) ||
    row.executionAvailable !== false ||
    row.requiresNewPayoutReviews !== true
  )
    throw new Error("Preuves du tour incohérentes.");
  return { ...row, version: 1, executionAvailable: false, requiresNewPayoutReviews: true };
}
export function parseRoundReplanDecision(value: unknown): RoundReplanDecision {
  if (value === null || typeof value !== "object") throw new Error("Plan non vérifiable.");
  const row = value as RoundReplanDecision;
  parseRoundReplanPreview({
    ...row.payload,
    executionAvailable: row.executionAvailable,
    requiresNewPayoutReviews: row.requiresNewPayoutReviews,
  });
  const payload = row.payload;
  if (
    !/^tnd_[A-Za-z0-9_-]{1,45}$/.test(row.publicReference) ||
    !["VOTING", "APPROVED", "REJECTED", "EXPIRED", "EXECUTED"].includes(row.status) ||
    (row.status === "EXECUTED" && row.payload.mode !== "DEFER") ||
    typeof row.expiresAt !== "string" ||
    !Number.isFinite(Date.parse(row.expiresAt)) ||
    !/^[a-f0-9]{64}$/.test(payload.snapshotHash) ||
    typeof payload.reason !== "string" ||
    payload.reason.trim().length < 3 ||
    payload.reason.length > 500 ||
    !["DEFER", "REDUCED_PAYOUT"].includes(payload.mode) ||
    (payload.mode === "REDUCED_PAYOUT" && payload.newDueAt !== null) ||
    (payload.mode === "DEFER" &&
      (typeof payload.newDueAt !== "string" ||
        !Number.isFinite(Date.parse(payload.newDueAt)) ||
        Date.parse(payload.newDueAt) <= Date.parse(payload.previousDueAt)))
  )
    throw new Error("Plan incohérent.");
  return row;
}
export async function requestRoundReplan(
  session: ControlSession,
  context: RefundContext,
  roundNumber: number,
  action:
    | "preview"
    | "read"
    | {
        mode: "DEFER" | "REDUCED_PAYOUT";
        newDueAt?: string;
        note: string;
        expiresAt: string;
        expectedEvidenceHash: string;
      },
  fetcher: typeof fetch = fetch,
) {
  if (
    !canConfigureRefundMode(session) ||
    typeof context.environment !== "string" ||
    typeof context.countryCode !== "string" ||
    !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(context.reference) ||
    !/^[A-Z]{2}$/.test(context.countryCode) ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment) ||
    !Number.isSafeInteger(roundNumber) ||
    roundNumber < 1
  )
    throw new Error("Contexte ou autorisation invalide.");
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
  const post = typeof action === "object";
  if (
    post &&
    (!["DEFER", "REDUCED_PAYOUT"].includes(action.mode) ||
      action.note.trim().length < 3 ||
      action.note.length > 500 ||
      !Number.isFinite(Date.parse(action.expiresAt)) ||
      Date.parse(action.expiresAt) <= Date.now() ||
      !/^[a-f0-9]{64}$/.test(action.expectedEvidenceHash) ||
      (action.mode === "REDUCED_PAYOUT" && action.newDueAt !== undefined) ||
      (action.mode === "DEFER" &&
        (action.newDueAt === undefined ||
          !Number.isFinite(Date.parse(action.newDueAt)) ||
          Date.parse(action.newDueAt) <= Date.now())))
  )
    throw new Error("Proposition invalide.");
  const endpoint = post
    ? "refund-replans"
    : action === "preview"
      ? "refund-replan-preview"
      : "refund-replan";
  const url = `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(context.reference)}/rounds/${String(roundNumber)}/${endpoint}`;
  const response = await fetcher(
    post
      ? url
      : `${url}?${new URLSearchParams({ countryCode: context.countryCode, environment: context.environment })}`,
    {
      method: post ? "POST" : "GET",
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(30_000),
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(post ? { "content-type": "application/json" } : {}),
      },
      ...(post
        ? {
            body: JSON.stringify({
              ...action,
              countryCode: context.countryCode,
              environment: context.environment,
            }),
          }
        : {}),
    },
  );
  if (!response.ok) throw new Error("Plan inaccessible ou décision refusée.");
  const raw: unknown = await response.json();
  if (action === "read" && raw === null) return null;
  const result =
    action === "preview" ? parseRoundReplanPreview(raw) : parseRoundReplanDecision(raw);
  const evidence = "payload" in result ? result.payload : result;
  if (
    evidence.roundNumber !== roundNumber ||
    evidence.countryCode !== context.countryCode ||
    evidence.environment !== context.environment ||
    (post && evidence.evidenceHash !== action.expectedEvidenceHash)
  )
    throw new Error("Plan substitué ou contexte différent.");
  return result;
}
