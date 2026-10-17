import type { ControlSession } from "../auth/control-session";
import type { RefundContext } from "./tontine-refund-mode";
import { parseRoundReplanDecision, type RoundReplanDecision } from "./tontine-round-replan";

export type ReducedPhase = "COMPLIANCE" | "FRAUD" | "EXECUTION";
export const reducedPhases: ReducedPhase[] = ["COMPLIANCE", "FRAUD", "EXECUTION"];
const permissions = {
  COMPLIANCE: "tontine.compliance.review",
  FRAUD: "tontine.fraud.review",
  EXECUTION: "tontine.payout.reduced.execute",
} as const;
const maximum = 9_223_372_036_854_775_807n;
export interface ReducedPreparation {
  publicReference: string;
  decisionReference: string;
  decisionSnapshotHash: string;
  countryCode: string;
  environment: string;
  currencyCode: string;
  version: 1;
  allocationPolicy: "EXACT_V1" | "LARGEST_REMAINDER_V1" | "EXACT_FRACTIONAL_V1";
  roundNumber: number;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  snapshotHash: string;
  originalGross: string;
  refundedPrincipal: string;
  remainingGross: string;
  originalPayoutReference: string | null;
  complianceReviewed: boolean;
  fraudReviewed: boolean;
  moneyMoved: false;
  executionAvailable: boolean;
  amounts: {
    gross: string;
    fee: string;
    tax: string;
    commission: string;
    net: string;
    allocations: {
      memberId: string;
      allocationBps: number;
      amount: string;
      fractionalAtoms?: number;
    }[];
  };
}
export interface ReducedPaidProof {
  publicReference: string;
  preparationReference: string;
  status: "PAID";
  snapshotHash: string;
  countryCode: string;
  environment: string;
  currencyCode: string;
  roundNumber: number;
  paidAt: string;
  moneyMoved: true;
  executionAvailable: false;
}
export interface ReducedView {
  preparation: ReducedPreparation;
  settlement: ReducedPaidProof | null;
}
function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Preuve réduite invalide.");
  return value as Record<string, unknown>;
}
function text(value: unknown, pattern: RegExp): string {
  if (typeof value !== "string" || !pattern.test(value))
    throw new Error("Preuve réduite invalide.");
  return value;
}
function amount(value: unknown, positive = false): string {
  const result = text(value, /^(0|[1-9]\d{0,18})$/);
  if (BigInt(result) > maximum || (positive && BigInt(result) === 0n))
    throw new Error("Montant réduit invalide.");
  return result;
}
function scope(row: Record<string, unknown>) {
  const roundNumber = row.roundNumber;
  if (typeof roundNumber !== "number" || !Number.isSafeInteger(roundNumber) || roundNumber < 1)
    throw new Error("Tour invalide.");
  return {
    countryCode: text(row.countryCode, /^[A-Z]{2}$/),
    environment: text(row.environment, /^[A-Za-z][A-Za-z0-9_-]{0,29}$/),
    currencyCode: text(row.currencyCode, /^[A-Z]{3}$/),
    roundNumber,
  };
}
export function parseReducedPreparation(value: unknown): ReducedPreparation {
  const row = record(value);
  // Older API responses omitted this field and only supported exact allocations.
  const allocationPolicy = row.allocationPolicy === undefined ? "EXACT_V1" : row.allocationPolicy;
  if (
    allocationPolicy !== "EXACT_V1" &&
    allocationPolicy !== "LARGEST_REMAINDER_V1" &&
    allocationPolicy !== "EXACT_FRACTIONAL_V1"
  )
    throw new Error("Règle de répartition inconnue.");
  const context = scope(row);
  const amounts = record(row.amounts);
  const gross = amount(amounts.gross, true),
    fee = amount(amounts.fee),
    tax = amount(amounts.tax),
    commission = amount(amounts.commission),
    net = amount(amounts.net, true);
  const originalGross = amount(row.originalGross, true),
    refundedPrincipal = amount(row.refundedPrincipal, true),
    remainingGross = amount(row.remainingGross, true);
  if (
    row.version !== 1 ||
    !["PENDING_REVIEW", "APPROVED", "REJECTED"].includes(String(row.status)) ||
    typeof row.complianceReviewed !== "boolean" ||
    typeof row.fraudReviewed !== "boolean" ||
    (row.fraudReviewed && !row.complianceReviewed) ||
    (row.status === "APPROVED" && (!row.complianceReviewed || !row.fraudReviewed)) ||
    (row.status === "PENDING_REVIEW" && row.fraudReviewed) ||
    (row.status === "REJECTED" && !row.complianceReviewed) ||
    row.moneyMoved !== false ||
    row.executionAvailable !== (row.status === "APPROVED") ||
    gross !== remainingGross ||
    BigInt(originalGross) !== BigInt(refundedPrincipal) + BigInt(remainingGross) ||
    BigInt(gross) !== BigInt(net) + BigInt(fee) + BigInt(tax) ||
    BigInt(commission) > BigInt(fee) ||
    !Array.isArray(amounts.allocations) ||
    amounts.allocations.length === 0 ||
    amounts.allocations.length > 10_000
  )
    throw new Error("Montants ou revues incohérents.");
  const allocations = amounts.allocations.map((value: unknown) => {
    const item = record(value);
    const allocationBps = item.allocationBps;
    const part = amount(item.amount, allocationPolicy !== "EXACT_FRACTIONAL_V1");
    const fraction = item.fractionalAtoms;
    if (allocationPolicy === "EXACT_FRACTIONAL_V1") {
      if (
        typeof fraction !== "number" ||
        !Number.isInteger(fraction) ||
        fraction < 0 ||
        fraction > 9999 ||
        BigInt(part) * 10000n + BigInt(fraction) <= 0n
      )
        throw new Error("Fraction invalide.");
    } else if (fraction !== undefined) throw new Error("Fraction sans contrat exact.");
    if (
      typeof allocationBps !== "number" ||
      !Number.isInteger(allocationBps) ||
      allocationBps <= 0 ||
      allocationBps > 10_000
    )
      throw new Error("Répartition incohérente.");
    return {
      memberId: text(item.memberId, /^[A-Za-z0-9_-]{1,80}$/),
      allocationBps,
      amount: part,
      ...(typeof fraction === "number" ? { fractionalAtoms: fraction } : {}),
    };
  });
  if (
    new Set(allocations.map((item) => item.memberId)).size !== allocations.length ||
    allocations.reduce((sum, item) => sum + item.allocationBps, 0) !== 10_000
  )
    throw new Error("Parts incomplètes ou dupliquées.");
  const ranked = allocations
    .map((item, index) => {
      const numerator = BigInt(net) * BigInt(item.allocationBps);
      return {
        index,
        amount: item.amount,
        fractionalAtoms: item.fractionalAtoms,
        base: numerator / 10_000n,
        remainder: numerator % 10_000n,
      };
    })
    .sort((left, right) =>
      left.remainder === right.remainder
        ? left.index - right.index
        : left.remainder > right.remainder
          ? -1
          : 1,
    );
  const remaining = BigInt(net) - ranked.reduce((sum, item) => sum + item.base, 0n);
  if (
    ranked.some((item, priority) => {
      if (allocationPolicy === "EXACT_FRACTIONAL_V1")
        return (
          BigInt(item.amount) * 10000n + BigInt(item.fractionalAtoms ?? -1) !==
          item.base * 10000n + item.remainder
        );
      if (allocationPolicy === "EXACT_V1")
        return item.remainder !== 0n || BigInt(item.amount) !== item.base;
      return BigInt(item.amount) !== item.base + (BigInt(priority) < remaining ? 1n : 0n);
    })
  )
    throw new Error("Répartition incohérente.");
  return {
    ...context,
    version: 1,
    allocationPolicy,
    publicReference: text(row.publicReference, /^tnrp_[A-Za-z0-9_-]{1,45}$/),
    decisionReference: text(row.decisionReference, /^tnd_[A-Za-z0-9_-]{1,45}$/),
    decisionSnapshotHash: text(row.decisionSnapshotHash, /^[a-f0-9]{64}$/),
    status: row.status as ReducedPreparation["status"],
    snapshotHash: text(row.snapshotHash, /^[a-f0-9]{64}$/),
    originalGross,
    refundedPrincipal,
    remainingGross,
    originalPayoutReference:
      row.originalPayoutReference === null
        ? null
        : text(row.originalPayoutReference, /^tnpay_[A-Za-z0-9_-]{1,44}$/),
    complianceReviewed: row.complianceReviewed,
    fraudReviewed: row.fraudReviewed,
    moneyMoved: false,
    executionAvailable: row.status === "APPROVED",
    amounts: { gross, fee, tax, commission, net, allocations },
  };
}
export function parseReducedPaidProof(value: unknown): ReducedPaidProof {
  const row = record(value);
  const paidAt = text(row.paidAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  if (
    !Number.isFinite(Date.parse(paidAt)) ||
    new Date(paidAt).toISOString() !== paidAt ||
    row.status !== "PAID" ||
    row.moneyMoved !== true ||
    row.executionAvailable !== false
  )
    throw new Error("Paiement réduit non vérifiable.");
  return {
    ...scope(row),
    publicReference: text(row.publicReference, /^tnrpay_[A-Za-z0-9_-]{1,43}$/),
    preparationReference: text(row.preparationReference, /^tnrp_[A-Za-z0-9_-]{1,45}$/),
    snapshotHash: text(row.snapshotHash, /^[a-f0-9]{64}$/),
    status: "PAID",
    paidAt,
    moneyMoved: true,
    executionAvailable: false,
  };
}
export function parseReducedExecution(value: unknown): ReducedView {
  const row = record(value);
  const preparation = parseReducedPreparation(row.preparation);
  const context = scope(row);
  if (
    row.preparationReference !== preparation.publicReference ||
    row.snapshotHash !== preparation.snapshotHash ||
    context.countryCode !== preparation.countryCode ||
    context.environment !== preparation.environment ||
    context.currencyCode !== preparation.currencyCode ||
    context.roundNumber !== preparation.roundNumber
  )
    throw new Error("Dossier d’exécution substitué.");
  if (row.status === "PAID") {
    const settlement = parseReducedPaidProof(row);
    if (preparation.status !== "APPROVED") throw new Error("Paiement sans nouvelles revues.");
    return { preparation, settlement };
  }
  if (
    row.status !== preparation.status ||
    row.moneyMoved !== false ||
    row.executionAvailable !== preparation.executionAvailable
  )
    throw new Error("État d’exécution incohérent.");
  return { preparation, settlement: null };
}
export function canReadReducedPayout(session: ControlSession, phase: ReducedPhase) {
  return (
    session.access.authenticated &&
    session.access.mfaVerified &&
    session.access.permissions.has(permissions[phase])
  );
}
function root(session: ControlSession, context: RefundContext, phase: ReducedPhase) {
  if (
    !canReadReducedPayout(session, phase) ||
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
    base.search ||
    base.hash
  )
    throw new Error("Adresse API non sécurisée.");
  return `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(context.reference)}`;
}
async function send(session: ControlSession, url: string, fetcher: typeof fetch, body?: object) {
  const response = await fetcher(url, {
    method: body === undefined ? "GET" : "POST",
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error("Dossier inaccessible ou action non confirmée.");
  return (await response.json()) as unknown;
}
function assertContext(row: ReducedPreparation | ReducedPaidProof, context: RefundContext) {
  if (row.countryCode !== context.countryCode || row.environment !== context.environment)
    throw new Error("Contexte substitué.");
}
export async function readReducedForDecision(
  session: ControlSession,
  context: RefundContext,
  decision: string,
  fetcher: typeof fetch = fetch,
) {
  const base = root(session, context, "COMPLIANCE");
  if (!/^tnd_[A-Za-z0-9_-]{1,45}$/.test(decision)) throw new Error("Consentement invalide.");
  const raw = await send(
    session,
    `${base}/refund-replans/${encodeURIComponent(decision)}/reduced-preparation?${new URLSearchParams({ countryCode: context.countryCode, environment: context.environment })}`,
    fetcher,
  );
  if (raw === null) return null;
  const result = parseReducedPreparation(raw);
  assertContext(result, context);
  if (result.decisionReference !== decision) throw new Error("Consentement substitué.");
  return result;
}
export async function readReducedPayout(
  session: ControlSession,
  context: RefundContext,
  preparation: string,
  phase: ReducedPhase,
  fetcher: typeof fetch = fetch,
): Promise<ReducedView> {
  const base = root(session, context, phase);
  if (!/^tnrp_[A-Za-z0-9_-]{1,45}$/.test(preparation)) throw new Error("Dossier invalide.");
  const raw = await send(
    session,
    `${base}/reduced-preparations/${encodeURIComponent(preparation)}/${phase.toLowerCase()}?${new URLSearchParams({ countryCode: context.countryCode, environment: context.environment })}`,
    fetcher,
  );
  const result =
    phase === "EXECUTION"
      ? parseReducedExecution(raw)
      : { preparation: parseReducedPreparation(raw), settlement: null };
  assertContext(result.preparation, context);
  if (result.preparation.publicReference !== preparation) throw new Error("Dossier substitué.");
  return result;
}
export type ReducedIntent =
  | { kind: "prepare"; phase: "COMPLIANCE"; plan: RoundReplanDecision }
  | {
      kind: "review";
      phase: "COMPLIANCE" | "FRAUD";
      preparation: ReducedPreparation;
      approve: boolean;
    }
  | { kind: "execute"; phase: "EXECUTION"; preparation: ReducedPreparation };
export function reducedFinancialFingerprint(row: ReducedPreparation) {
  return JSON.stringify([
    row.publicReference,
    row.decisionReference,
    row.decisionSnapshotHash,
    row.snapshotHash,
    row.roundNumber,
    row.countryCode,
    row.environment,
    row.currencyCode,
    row.originalGross,
    row.refundedPrincipal,
    row.remainingGross,
    row.originalPayoutReference,
    row.allocationPolicy,
    row.amounts,
  ]);
}
export function assertReducedPlanPreparation(plan: RoundReplanDecision, row: ReducedPreparation) {
  if (
    plan.payload.mode !== "REDUCED_PAYOUT" ||
    row.decisionReference !== plan.publicReference ||
    row.decisionSnapshotHash !== plan.payload.snapshotHash ||
    row.originalGross !== plan.payload.originalGross ||
    row.remainingGross !== plan.payload.remainingGross ||
    row.refundedPrincipal !== plan.payload.refundedPrincipal ||
    row.roundNumber !== plan.payload.roundNumber ||
    row.currencyCode !== plan.payload.currencyCode ||
    row.countryCode !== plan.payload.countryCode ||
    row.environment !== plan.payload.environment
  )
    throw new Error("Préparation différente du consentement affiché.");
}
export function reducedIntentConfirmed(intent: ReducedIntent, view: ReducedView) {
  if (intent.kind === "prepare") {
    assertReducedPlanPreparation(intent.plan, view.preparation);
    return true;
  }
  if (
    reducedFinancialFingerprint(intent.preparation) !==
    reducedFinancialFingerprint(view.preparation)
  )
    throw new Error("Empreinte ou montants substitués.");
  if (intent.kind === "execute") return view.settlement !== null;
  return intent.approve
    ? intent.phase === "COMPLIANCE"
      ? view.preparation.complianceReviewed && view.preparation.status !== "REJECTED"
      : view.preparation.status === "APPROVED" && view.preparation.fraudReviewed
    : view.preparation.status === "REJECTED";
}
export async function reconcileReducedIntent(
  session: ControlSession,
  context: RefundContext,
  intent: ReducedIntent,
  fetcher: typeof fetch = fetch,
) {
  if (intent.kind === "prepare") {
    const found = await readReducedForDecision(
      session,
      context,
      intent.plan.publicReference,
      fetcher,
    );
    if (found === null) return { view: null, confirmed: false };
    const view = { preparation: found, settlement: null };
    return { view, confirmed: reducedIntentConfirmed(intent, view) };
  }
  const view = await readReducedPayout(
    session,
    context,
    intent.preparation.publicReference,
    intent.phase,
    fetcher,
  );
  return { view, confirmed: reducedIntentConfirmed(intent, view) };
}
export async function performReducedIntent(
  session: ControlSession,
  context: RefundContext,
  intent: ReducedIntent,
  note: string,
  fetcher: typeof fetch = fetch,
): Promise<ReducedView> {
  const base = root(session, context, intent.phase);
  if (note.trim().length < 3 || note.length > 500) throw new Error("Justification requise.");
  let endpoint: string;
  let hash: string;
  if (intent.kind === "prepare") {
    const plan = parseRoundReplanDecision(intent.plan);
    if (
      plan.status !== "APPROVED" ||
      plan.payload.mode !== "REDUCED_PAYOUT" ||
      plan.payload.countryCode !== context.countryCode ||
      plan.payload.environment !== context.environment
    )
      throw new Error("Consentement réduit non approuvé.");
    endpoint = `refund-replans/${encodeURIComponent(intent.plan.publicReference)}/reduced-preparation`;
    hash = intent.plan.payload.snapshotHash;
  } else {
    if (
      intent.kind === "review" &&
      (!["COMPLIANCE", "FRAUD"].includes(intent.phase) || typeof intent.approve !== "boolean")
    )
      throw new Error("Revue invalide.");
    const prep = parseReducedPreparation(intent.preparation);
    assertContext(prep, context);
    if (
      intent.kind === "execute"
        ? prep.status !== "APPROVED"
        : prep.status !== "PENDING_REVIEW" ||
          (intent.phase === "COMPLIANCE"
            ? prep.complianceReviewed
            : !prep.complianceReviewed || prep.fraudReviewed)
    )
      throw new Error("Étape indisponible.");
    endpoint = `reduced-preparations/${encodeURIComponent(prep.publicReference)}/${intent.kind === "execute" ? "execute" : `${intent.phase.toLowerCase()}-review`}`;
    hash = prep.snapshotHash;
  }
  const posted = await send(session, `${base}/${endpoint}`, fetcher, {
    countryCode: context.countryCode,
    environment: context.environment,
    expectedSnapshotHash: hash,
    note: note.trim(),
    ...(intent.kind === "review" ? { approve: intent.approve } : {}),
  });
  const postProof =
    intent.kind === "execute" ? parseReducedPaidProof(posted) : parseReducedPreparation(posted);
  assertContext(postProof, context);
  if (intent.kind === "prepare")
    assertReducedPlanPreparation(intent.plan, postProof as ReducedPreparation);
  else if (
    intent.kind === "execute"
      ? (postProof as ReducedPaidProof).preparationReference !==
          intent.preparation.publicReference || postProof.snapshotHash !== hash
      : reducedFinancialFingerprint(postProof as ReducedPreparation) !==
        reducedFinancialFingerprint(intent.preparation)
  )
    throw new Error("Réponse de décision substituée.");
  const read = await reconcileReducedIntent(session, context, intent, fetcher);
  if (
    !read.confirmed ||
    read.view?.preparation.snapshotHash !== postProof.snapshotHash ||
    (intent.kind === "execute" &&
      JSON.stringify(read.view.settlement) !== JSON.stringify(postProof))
  )
    throw new Error("Résultat non rapproché.");
  return read.view;
}
export function formatReducedAmount(value: string, currency: string, fractionalAtoms?: number) {
  amount(value);
  text(currency, /^[A-Z]{3}$/);
  if (
    fractionalAtoms !== undefined &&
    (!Number.isInteger(fractionalAtoms) || fractionalAtoms < 0 || fractionalAtoms > 9999)
  )
    throw new Error("Fraction invalide.");
  const currencyDigits =
    new Intl.NumberFormat("fr-FR", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  const digits = currencyDigits + (fractionalAtoms === undefined ? 0 : 4);
  const padded = (
    fractionalAtoms === undefined ? value : value + String(fractionalAtoms).padStart(4, "0")
  ).padStart(digits + 1, "0");
  const whole = digits === 0 ? padded : padded.slice(0, -digits);
  let fraction = digits === 0 ? "" : padded.slice(-digits);
  if (fractionalAtoms !== undefined)
    while (fraction.length > currencyDigits && fraction.endsWith("0"))
      fraction = fraction.slice(0, -1);
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${fraction ? `,${fraction}` : ""} ${currency}`;
}
