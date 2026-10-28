import { statementCsvCell } from "../financial-document/wallet-statement-policy.js";
import { EXACT_LEDGER_SCALE } from "../ledger/exact-ledger-precision.js";

export const BUDGET_EXPORT_MAX_TRANSACTIONS = 2000;
export interface BudgetExportSnapshot {
  budgetId: string;
  title: string;
  currencyCode: string;
  scope: string;
  periodStart: string;
  periodEnd: string;
  calculatedAt: string;
  limitAmount: string;
  spentAtoms: string;
  items: { transactionId: string; effectiveAt: string; description: string; atoms: string }[];
}

/** Exact decimal MINOR units, not a rounded major-currency display value. */
export function budgetExportDecimal(atoms: bigint): string {
  const negative = atoms < 0n;
  const magnitude = negative ? -atoms : atoms;
  const whole = magnitude / EXACT_LEDGER_SCALE;
  const fraction = (magnitude % EXACT_LEDGER_SCALE).toString().padStart(4, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole.toString()}${fraction === "" ? "" : `.${fraction}`}`;
}

export function validateBudgetExportSnapshot(snapshot: BudgetExportSnapshot): void {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const date = (value: string) =>
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
  if (
    !uuid.test(snapshot.budgetId) ||
    !/^[A-Z]{3}$/.test(snapshot.currencyCode) ||
    !["PERIOD", "CATEGORY", "MERCHANT", "PROJECT", "GROUP"].includes(snapshot.scope) ||
    snapshot.title.trim() === "" ||
    snapshot.title.length > 120 ||
    !date(snapshot.periodStart) ||
    !date(snapshot.periodEnd) ||
    !date(snapshot.calculatedAt) ||
    snapshot.periodEnd <= snapshot.periodStart ||
    !/^[1-9]\d{0,18}$/.test(snapshot.limitAmount) ||
    BigInt(snapshot.limitAmount) > 9223372036854775807n ||
    !/^(0|[1-9]\d{0,79})$/.test(snapshot.spentAtoms) ||
    snapshot.items.length > BUDGET_EXPORT_MAX_TRANSACTIONS
  )
    throw new Error("Invalid private budget export");
  let spent = 0n;
  const ids = new Set<string>();
  for (const item of snapshot.items) {
    if (
      !uuid.test(item.transactionId) ||
      ids.has(item.transactionId) ||
      !date(item.effectiveAt) ||
      item.effectiveAt < snapshot.periodStart ||
      item.effectiveAt > snapshot.periodEnd ||
      item.description.length > 500 ||
      !/^[1-9]\d{0,79}$/.test(item.atoms)
    )
      throw new Error("Invalid budget export transaction");
    ids.add(item.transactionId);
    spent += BigInt(item.atoms);
  }
  if (spent !== BigInt(snapshot.spentAtoms)) throw new Error("Budget export does not reconcile");
}
export function renderBudgetCsv(snapshot: BudgetExportSnapshot): Buffer {
  validateBudgetExportSnapshot(snapshot);
  const spent = BigInt(snapshot.spentAtoms);
  const text = statementCsvCell;
  const common = [
    "1",
    text("PRIVATE_BUDGET_TRACKING_NOT_BANK_STATEMENT"),
    text(snapshot.budgetId),
    text(snapshot.title),
    text(snapshot.currencyCode),
    text(snapshot.scope),
    text(snapshot.periodStart),
    text(snapshot.periodEnd),
    text(snapshot.calculatedAt),
  ];
  const row = (kind: string, id: string, at: string, description: string, amount: bigint) =>
    [
      ...common,
      text(kind),
      text(id),
      text(at),
      text(description),
      budgetExportDecimal(amount),
    ].join(",");
  return Buffer.from(
    [
      "schema_version,document_kind,budget_reference,budget_title,currency,scope,period_start_utc,period_end_utc,calculated_at_utc,record_type,transaction_reference,effective_at_utc,description,amount_minor_exact",
      row(
        "LIMIT",
        "",
        "",
        "Planning limit, not reserved funds",
        BigInt(snapshot.limitAmount) * EXACT_LEDGER_SCALE,
      ),
      row(
        "SPENT",
        "",
        "",
        "Counted posted debits, not necessarily the full transaction amount",
        spent,
      ),
      row(
        "REMAINING",
        "",
        "",
        "Planning difference, not wallet balance",
        BigInt(snapshot.limitAmount) * EXACT_LEDGER_SCALE - spent,
      ),
      ...snapshot.items.map((item) =>
        row(
          "TRANSACTION",
          item.transactionId,
          item.effectiveAt,
          item.description,
          BigInt(item.atoms),
        ),
      ),
    ].join("\r\n") + "\r\n",
    "utf8",
  );
}
