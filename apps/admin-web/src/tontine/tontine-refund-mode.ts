import type { ControlSession } from "../auth/control-session";

export interface RefundContext {
  reference: string;
  countryCode: string;
  environment: string;
}
export interface RefundMode {
  formula?: {
    version: 1;
    code: "ELIGIBLE_REMAINING_PRINCIPAL";
    refundFees: false;
    refundTaxes: false;
    requireUnanimousConsent: true;
    requireFundVerification: true;
  } | null;
  version: 1;
  mode: "MANUAL" | "AUTOMATIC";
  automaticExecutionEnabled: boolean;
  readiness: "REFUND_EXECUTION_NOT_IMPLEMENTED" | "AUTOMATIC_EXECUTION_CONFIGURED";
  requiresApprovedFormula: boolean;
}
export function canConfigureRefundMode(session: ControlSession): boolean {
  return (
    session.access.authenticated &&
    session.access.mfaVerified &&
    session.access.permissions.has("tontine.compliance.review")
  );
}
export function parseRefundMode(value: unknown): RefundMode {
  if (
    typeof value !== "object" ||
    value === null ||
    !("version" in value) ||
    value.version !== 1 ||
    !("mode" in value) ||
    (value.mode !== "MANUAL" && value.mode !== "AUTOMATIC") ||
    !("automaticExecutionEnabled" in value) ||
    typeof value.automaticExecutionEnabled !== "boolean" ||
    !("readiness" in value) ||
    value.readiness !==
      (value.automaticExecutionEnabled
        ? "AUTOMATIC_EXECUTION_CONFIGURED"
        : "REFUND_EXECUTION_NOT_IMPLEMENTED") ||
    !("requiresApprovedFormula" in value) ||
    typeof value.requiresApprovedFormula !== "boolean"
  )
    throw new Error("Configuration de remboursement incohérente.");
  const raw = "formula" in value ? value.formula : null;
  let formula: NonNullable<RefundMode["formula"]> | null = null;
  if (raw !== null) {
    if (
      value.mode !== "AUTOMATIC" ||
      typeof raw !== "object" ||
      Object.keys(raw).length !== 6 ||
      !("version" in raw) ||
      raw.version !== 1 ||
      !("code" in raw) ||
      raw.code !== "ELIGIBLE_REMAINING_PRINCIPAL" ||
      !("refundFees" in raw) ||
      raw.refundFees !== false ||
      !("refundTaxes" in raw) ||
      raw.refundTaxes !== false ||
      !("requireUnanimousConsent" in raw) ||
      raw.requireUnanimousConsent !== true ||
      !("requireFundVerification" in raw) ||
      raw.requireFundVerification !== true
    )
      throw new Error("Formule de remboursement incohérente.");
    formula = {
      version: 1,
      code: "ELIGIBLE_REMAINING_PRINCIPAL",
      refundFees: false,
      refundTaxes: false,
      requireUnanimousConsent: true,
      requireFundVerification: true,
    };
  }
  if (value.requiresApprovedFormula !== (value.mode === "AUTOMATIC" && formula === null))
    throw new Error("Configuration de remboursement incohérente.");
  if (value.automaticExecutionEnabled && (value.mode !== "AUTOMATIC" || formula === null))
    throw new Error("Activation automatique sans formule approuvée.");
  return {
    version: 1,
    mode: value.mode,
    automaticExecutionEnabled: value.automaticExecutionEnabled,
    readiness: value.automaticExecutionEnabled
      ? "AUTOMATIC_EXECUTION_CONFIGURED"
      : "REFUND_EXECUTION_NOT_IMPLEMENTED",
    requiresApprovedFormula: value.requiresApprovedFormula,
    ...("formula" in value ? { formula } : {}),
  };
}
async function request(
  session: ControlSession,
  context: RefundContext,
  decision: { mode: RefundMode["mode"]; note: string; enableAutomaticExecution?: boolean } | null,
  fetcher: typeof fetch,
): Promise<RefundMode> {
  if (!canConfigureRefundMode(session)) throw new Error("Configuration non autorisée.");
  if (
    !/^tnt_[A-Za-z0-9_-]+$/.test(context.reference) ||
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
  if (
    decision !== null &&
    (!["MANUAL", "AUTOMATIC"].includes(decision.mode) ||
      (decision.enableAutomaticExecution !== undefined &&
        typeof decision.enableAutomaticExecution !== "boolean") ||
      (decision.enableAutomaticExecution === true && decision.mode !== "AUTOMATIC") ||
      decision.note.trim().length < 3 ||
      decision.note.length > 500)
  )
    throw new Error("Décision invalide.");
  const path = `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(context.reference)}/refund-mode`;
  const url =
    decision === null
      ? `${path}?${new URLSearchParams({ countryCode: context.countryCode, environment: context.environment })}`
      : path;
  const response = await fetcher(url, {
    method: decision === null ? "GET" : "POST",
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(30_000),
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(decision === null ? {} : { "content-type": "application/json" }),
    },
    ...(decision === null
      ? {}
      : {
          body: JSON.stringify({
            countryCode: context.countryCode,
            environment: context.environment,
            mode: decision.mode,
            note: decision.note.trim(),
            ...(decision.enableAutomaticExecution === undefined
              ? {}
              : { enableAutomaticExecution: decision.enableAutomaticExecution }),
          }),
        }),
  });
  if (!response.ok) throw new Error("Configuration inaccessible ou modification refusée.");
  return parseRefundMode(await response.json());
}
export const readRefundMode = (
  session: ControlSession,
  context: RefundContext,
  fetcher: typeof fetch = fetch,
) => request(session, context, null, fetcher);
export const configureRefundMode = (
  session: ControlSession,
  context: RefundContext,
  decision: { mode: RefundMode["mode"]; note: string; enableAutomaticExecution?: boolean },
  fetcher: typeof fetch = fetch,
) => request(session, context, decision, fetcher);
