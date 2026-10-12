import type { ControlSession } from "../auth/control-session";
import type { RefundContext } from "./tontine-refund-mode";

export interface RefundSettlement {
  publicReference: string;
  refundReference: string;
  contributionReference: string;
  status: "PAID";
  amount: string;
  currencyCode: string;
  paidAt: string;
}
export interface RefundSettlementPreview {
  refundReference: string;
  status: "APPROVED";
  amount: string;
  currencyCode: string;
  contributionReference: string;
  walletReference: string;
  snapshotHash: string;
  executionAuthorized: false;
}
export function parseRefundSettlementPreview(
  value: unknown,
  refund: string,
): RefundSettlementPreview {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Prévisualisation invalide.");
  const row = value as Record<string, unknown>;
  if (
    row.refundReference !== refund ||
    row.status !== "APPROVED" ||
    row.executionAuthorized !== false ||
    typeof row.amount !== "string" ||
    !/^[1-9]\d{0,18}$/.test(row.amount) ||
    typeof row.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(row.currencyCode) ||
    typeof row.contributionReference !== "string" ||
    !/^[A-Za-z0-9_-]{3,100}$/.test(row.contributionReference) ||
    typeof row.walletReference !== "string" ||
    !/^[A-Za-z0-9_-]{3,100}$/.test(row.walletReference) ||
    typeof row.snapshotHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(row.snapshotHash)
  )
    throw new Error("Dossier affiché incohérent.");
  return row as unknown as RefundSettlementPreview;
}
export function canExecuteRefund(session: ControlSession) {
  return (
    session.access.authenticated &&
    session.access.mfaVerified &&
    session.access.permissions.has("tontine.refund.execute")
  );
}
export function parseRefundSettlement(value: unknown, refundReference: string): RefundSettlement {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Preuve de remboursement invalide.");
  const row = value as Record<string, unknown>;
  if (
    row.refundReference !== refundReference ||
    row.status !== "PAID" ||
    typeof row.publicReference !== "string" ||
    !/^tnrs_[A-Za-z0-9_-]{1,45}$/.test(row.publicReference) ||
    typeof row.contributionReference !== "string" ||
    !/^[A-Za-z0-9_-]{3,100}$/.test(row.contributionReference) ||
    typeof row.amount !== "string" ||
    !/^[1-9]\d{0,18}$/.test(row.amount) ||
    typeof row.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(row.currencyCode) ||
    typeof row.paidAt !== "string" ||
    !Number.isFinite(Date.parse(row.paidAt))
  )
    throw new Error("Preuve de remboursement incohérente.");
  return row as unknown as RefundSettlement;
}
async function settlementRequest(
  session: ControlSession,
  context: RefundContext,
  refundReference: string,
  note: string | null,
  fetcher: typeof fetch = fetch,
  expectedSnapshotHash?: string,
  preview = false,
) {
  if (!canExecuteRefund(session)) throw new Error("Exécution non autorisée.");
  if (
    !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(context.reference) ||
    !/^tnrf_[A-Za-z0-9_-]{1,45}$/.test(refundReference) ||
    !/^[A-Z]{2}$/.test(context.countryCode) ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment) ||
    (note !== null && (note.trim().length < 3 || note.length > 500))
  )
    throw new Error("Contexte ou justification invalide.");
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
  const scope = { countryCode: context.countryCode, environment: context.environment };
  if (expectedSnapshotHash !== undefined && !/^[a-f0-9]{64}$/.test(expectedSnapshotHash))
    throw new Error("Empreinte invalide.");
  const url = `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(context.reference)}/refund-instructions/${encodeURIComponent(refundReference)}/${preview ? "settlement-preview" : "settlement"}`;
  const response = await fetcher(note === null ? `${url}?${new URLSearchParams(scope)}` : url, {
    method: note === null ? "GET" : "POST",
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json" },
    ...(note === null
      ? {}
      : {
          body: JSON.stringify({
            ...scope,
            note,
            ...(expectedSnapshotHash === undefined ? {} : { expectedSnapshotHash }),
          }),
        }),
  });
  if (!response.ok)
    throw new Error(
      "Opération non confirmée. Relisez le règlement avant toute nouvelle tentative.",
    );
  const row: unknown = await response.json();
  if (preview) return parseRefundSettlementPreview(row, refundReference);
  if (note === null && row === null) return null;
  return parseRefundSettlement(row, refundReference);
}
export async function readRefundSettlementPreview(
  session: ControlSession,
  context: RefundContext,
  refund: string,
  fetcher: typeof fetch = fetch,
) {
  const row = await settlementRequest(session, context, refund, null, fetcher, undefined, true);
  return parseRefundSettlementPreview(row, refund);
}
export async function requestRefundSettlement(
  session: ControlSession,
  context: RefundContext,
  refund: string,
  note: string | null,
  fetcher: typeof fetch = fetch,
  expectedSnapshotHash?: string,
): Promise<RefundSettlement | null> {
  const row = await settlementRequest(
    session,
    context,
    refund,
    note,
    fetcher,
    expectedSnapshotHash,
  );
  return row === null ? null : parseRefundSettlement(row, refund);
}
