import type { ControlSession } from "../auth/control-session";

export type SavingsKind = "WITHDRAWAL" | "RULE_RUN";
export interface SavingsDiagnosis {
  kind: SavingsKind;
  id: string;
  vaultId: string;
  status: string;
  amount: string;
  currencyCode: string;
  proof: "ABSENT" | "MISMATCH" | "CONFIRMED";
  ledgerLinked: boolean;
  requiresReview: boolean;
  canRepairAutomatically: false;
}
export interface SavingsReview {
  id: string;
  withdrawalRequestId: string | null;
  ruleRunId: string | null;
  status: "OPEN" | "APPROVED" | "REJECTED";
  diagnosis: SavingsDiagnosis;
  proposedByUserId: string;
  proposalReason: string;
  proposedAt: string;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
}
export interface SavingsResolution {
  id: string;
  reviewId: string;
  ledgerTransactionId: string;
  executedByUserId: string;
  executedAt: string;
  reason: string;
  outcome: SavingsDiagnosis;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function canReconcileSavings(
  session: ControlSession,
  action: "read" | "propose" | "decide" | "execute" = "read",
) {
  return (
    session.access.authenticated &&
    session.access.mfaVerified &&
    session.access.permissions.has("ledger.audit.read") &&
    (action === "read" || session.access.permissions.has(`savings.reconciliation.${action}`))
  );
}
function invalid(): never {
  throw new Error("Réponse de réconciliation incohérente. Rechargez le dossier.");
}
function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return invalid();
  return value as Record<string, unknown>;
}
function id(value: unknown): string {
  if (typeof value !== "string" || !uuid.test(value)) return invalid();
  return value;
}
function text(value: unknown): string {
  if (typeof value !== "string") return invalid();
  return value;
}
function date(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\dT/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  )
    return invalid();
  return value;
}
export function parseSavingsDiagnosis(value: unknown): SavingsDiagnosis {
  const row = record(value);
  if (
    (row.kind !== "WITHDRAWAL" && row.kind !== "RULE_RUN") ||
    (row.proof !== "ABSENT" && row.proof !== "MISMATCH" && row.proof !== "CONFIRMED") ||
    typeof row.amount !== "string" ||
    !/^[1-9]\d*$/.test(row.amount) ||
    typeof row.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(row.currencyCode) ||
    typeof row.ledgerLinked !== "boolean" ||
    typeof row.requiresReview !== "boolean" ||
    row.canRepairAutomatically !== false
  )
    return invalid();
  return {
    kind: row.kind,
    id: id(row.id),
    vaultId: id(row.vaultId),
    status: text(row.status),
    amount: row.amount,
    currencyCode: row.currencyCode,
    proof: row.proof,
    ledgerLinked: row.ledgerLinked,
    requiresReview: row.requiresReview,
    canRepairAutomatically: false,
  };
}
export function parseSavingsReview(value: unknown): SavingsReview {
  const row = record(value);
  if (row.status !== "OPEN" && row.status !== "APPROVED" && row.status !== "REJECTED")
    return invalid();
  const withdrawalRequestId = row.withdrawalRequestId === null ? null : id(row.withdrawalRequestId);
  const ruleRunId = row.ruleRunId === null ? null : id(row.ruleRunId);
  const diagnosis = parseSavingsDiagnosis(row.diagnosis);
  if (!diagnosis.requiresReview) return invalid();
  if (
    (withdrawalRequestId === null) === (ruleRunId === null) ||
    diagnosis.id !== (withdrawalRequestId ?? ruleRunId) ||
    diagnosis.kind !== (withdrawalRequestId === null ? "RULE_RUN" : "WITHDRAWAL")
  )
    return invalid();
  const maker = id(row.proposedByUserId);
  const checker = row.reviewedByUserId === null ? null : id(row.reviewedByUserId);
  if (
    row.status === "OPEN"
      ? checker !== null || row.reviewedAt !== null || row.reviewReason !== null
      : checker === null ||
        checker === maker ||
        row.reviewedAt === null ||
        typeof row.reviewReason !== "string"
  )
    return invalid();
  return {
    id: id(row.id),
    withdrawalRequestId,
    ruleRunId,
    diagnosis,
    status: row.status,
    proposedByUserId: maker,
    proposalReason: text(row.proposalReason),
    proposedAt: date(row.proposedAt),
    reviewedByUserId: checker,
    reviewedAt: row.reviewedAt === null ? null : date(row.reviewedAt),
    reviewReason: row.reviewReason === null ? null : text(row.reviewReason),
  };
}
export function parseSavingsResolution(value: unknown): SavingsResolution {
  const row = record(value),
    outcome = record(row.outcome);
  const diagnosis = parseSavingsDiagnosis(outcome);
  if (
    outcome.moneyMoved !== false ||
    outcome.metadataRepaired !== true ||
    diagnosis.proof !== "CONFIRMED" ||
    !diagnosis.ledgerLinked ||
    diagnosis.requiresReview
  )
    return invalid();
  if (diagnosis.status !== (diagnosis.kind === "WITHDRAWAL" ? "EXECUTED" : "COMPLETED"))
    return invalid();
  return {
    id: id(row.id),
    reviewId: id(row.reviewId),
    ledgerTransactionId: id(row.ledgerTransactionId),
    executedByUserId: id(row.executedByUserId),
    executedAt: date(row.executedAt),
    reason: text(row.reason),
    outcome: diagnosis,
  };
}
function target(value: string) {
  if (!uuid.test(value)) throw new Error("Indiquez une référence UUID valide.");
  return value;
}
function reason(value: string) {
  if (value.trim().length < 5 || value.trim().length > 1000)
    throw new Error("La justification doit contenir 5 à 1 000 caractères.");
  return value.trim();
}
function apiOrigin(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Origine API invalide.");
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username !== "" ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== "" ||
    url.pathname !== "/"
  )
    throw new Error("Une origine API HTTPS est requise (HTTP local uniquement).");
  return url.origin;
}
async function request(
  session: ControlSession,
  action: "read" | "propose" | "decide" | "execute",
  path: string,
  body: unknown,
  fetcher: typeof fetch,
  optional = false,
): Promise<unknown> {
  if (!canReconcileSavings(session, action))
    throw new Error("Accès à la réconciliation non autorisé ou MFA requise.");
  const response = await fetcher(
    `${apiOrigin(session.apiBaseUrl)}/v1/admin/savings/reconciliation${path}`,
    {
      method: body === undefined ? "GET" : "POST",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
  if (optional && response.status === 404) return null;
  if (!response.ok)
    throw new Error(
      response.status === 409
        ? "Le dossier a changé ou cette action n’est pas autorisée dans son état actuel. Rechargez-le."
        : "Réconciliation indisponible. Vérifiez vos droits et rechargez le dossier.",
    );
  return response.json() as Promise<unknown>;
}
export async function readSavingsDiagnosis(
  session: ControlSession,
  kind: SavingsKind,
  operationId: string,
  fetcher: typeof fetch = fetch,
) {
  const value = parseSavingsDiagnosis(
    await request(
      session,
      "read",
      `/${kind === "WITHDRAWAL" ? "withdrawals" : "rule-runs"}/${target(operationId)}`,
      undefined,
      fetcher,
    ),
  );
  if (value.id !== operationId || value.kind !== kind) return invalid();
  return value;
}
export async function readSavingsReview(
  session: ControlSession,
  reviewId: string,
  fetcher: typeof fetch = fetch,
) {
  const value = parseSavingsReview(
    await request(session, "read", `/reviews/${target(reviewId)}`, undefined, fetcher),
  );
  if (value.id !== reviewId) return invalid();
  return value;
}
export async function readSavingsResolution(
  session: ControlSession,
  reviewId: string,
  fetcher: typeof fetch = fetch,
) {
  const row = await request(
    session,
    "read",
    `/reviews/${target(reviewId)}/resolution`,
    undefined,
    fetcher,
    true,
  );
  if (row === null) return null;
  const value = parseSavingsResolution(row);
  if (value.reviewId !== reviewId) return invalid();
  return value;
}
export async function proposeSavingsReview(
  session: ControlSession,
  kind: SavingsKind,
  operationId: string,
  note: string,
  fetcher: typeof fetch = fetch,
) {
  const value = parseSavingsReview(
    await request(
      session,
      "propose",
      "/reviews",
      { kind, operationId: target(operationId), reason: reason(note) },
      fetcher,
    ),
  );
  if (
    value.diagnosis.id !== operationId ||
    value.diagnosis.kind !== kind ||
    value.proposalReason !== note.trim()
  )
    return invalid();
  return value;
}
export async function decideSavingsReview(
  session: ControlSession,
  reviewId: string,
  approved: boolean,
  note: string,
  fetcher: typeof fetch = fetch,
) {
  const value = parseSavingsReview(
    await request(
      session,
      "decide",
      `/reviews/${target(reviewId)}/decision`,
      { approved, reason: reason(note) },
      fetcher,
    ),
  );
  if (
    value.id !== reviewId ||
    value.status !== (approved ? "APPROVED" : "REJECTED") ||
    value.reviewReason !== note.trim()
  )
    return invalid();
  return value;
}
export async function repairSavingsReview(
  session: ControlSession,
  reviewId: string,
  note: string,
  fetcher: typeof fetch = fetch,
) {
  const value = parseSavingsResolution(
    await request(
      session,
      "execute",
      `/reviews/${target(reviewId)}/repair`,
      { reason: reason(note) },
      fetcher,
    ),
  );
  if (value.reviewId !== reviewId || value.reason !== note.trim()) return invalid();
  return value;
}
