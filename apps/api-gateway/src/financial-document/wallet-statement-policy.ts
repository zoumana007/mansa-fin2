import { createHash } from "node:crypto";
import {
  validateStoredStatementCalendar,
  type StatementCalendarContext,
} from "./wallet-statement-calendar.js";

export const STATEMENT_KIND = "WALLET_LEDGER_STATEMENT_V1";
export const STATEMENT_MAX_LINES = 5000;
export interface StatementLine {
  entryId: string;
  effectiveAt: string;
  postedAt: string;
  direction: "DEBIT" | "CREDIT";
  amountAtoms: string;
  balanceAtoms: string;
}
export interface WalletStatementSnapshot {
  kind: typeof STATEMENT_KIND;
  version: 1;
  templateVersion: "wallet-csv-v1" | "wallet-csv-v2";
  pdfPresentation?: "wallet-private-portrait-pdf-v4" | "wallet-private-refined-pdf-v5";
  requestHash: string;
  walletId: string;
  userId: string;
  currencyCode: string;
  countryCode: string;
  environment: string;
  periodStart: string;
  periodEnd: string;
  capturedAt: string;
  currencyDigits: number;
  openingAtoms: string;
  closingAtoms: string;
  creditAtoms: string;
  debitAtoms: string;
  lines: StatementLine[];
  calendarPeriod?: StatementCalendarContext;
}
export function statementHash(value: unknown): string {
  const canonical = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(canonical);
    if (item !== null && typeof item === "object")
      return Object.fromEntries(
        Object.entries(item)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, child]) => [key, canonical(child)]),
      );
    return item;
  };
  return createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex");
}
export function statementContentHash(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}
export function statementPeriod(start: string, end: string, now = new Date()) {
  const canonical = (value: string) =>
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
  if (
    !canonical(start) ||
    !canonical(end) ||
    end <= start ||
    Date.parse(end) > now.getTime() ||
    Date.parse(end) - Date.parse(start) > 366 * 86400000
  )
    throw new Error("Invalid statement UTC interval");
  return { start: new Date(start), end: new Date(end) };
}
export function validateStatement(value: unknown, hash: string): WalletStatementSnapshot {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !/^[a-f0-9]{64}$/.test(hash) ||
    statementHash(value) !== hash
  )
    throw new Error("Invalid statement fingerprint");
  const snapshot = value as WalletStatementSnapshot;
  const raw = value as Record<string, unknown>;
  if (
    raw.kind !== STATEMENT_KIND ||
    raw.version !== 1 ||
    (raw.pdfPresentation !== undefined &&
      raw.pdfPresentation !== "wallet-private-portrait-pdf-v4" &&
      raw.pdfPresentation !== "wallet-private-refined-pdf-v5") ||
    (raw.templateVersion !== "wallet-csv-v1" && raw.templateVersion !== "wallet-csv-v2") ||
    (raw.templateVersion === "wallet-csv-v2" && raw.calendarPeriod === undefined) ||
    !/^[a-f0-9]{64}$/.test(snapshot.requestHash) ||
    !/^[A-Z]{3}$/.test(snapshot.currencyCode) ||
    !/^[A-Z]{2}$/.test(snapshot.countryCode) ||
    typeof snapshot.environment !== "string" ||
    !snapshot.environment ||
    ![snapshot.walletId, snapshot.userId].every(
      (id) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id),
    ) ||
    !Number.isInteger(snapshot.currencyDigits) ||
    snapshot.currencyDigits < 0 ||
    snapshot.currencyDigits > 4 ||
    !Array.isArray(snapshot.lines) ||
    snapshot.lines.length > STATEMENT_MAX_LINES
  )
    throw new Error("Invalid statement contract");
  const captured = new Date(snapshot.capturedAt);
  if (raw.calendarPeriod !== undefined) validateStoredStatementCalendar(raw.calendarPeriod);
  if (!Number.isFinite(captured.getTime()) || captured.toISOString() !== snapshot.capturedAt)
    throw new Error("Invalid capture date");
  statementPeriod(snapshot.periodStart, snapshot.periodEnd, captured);
  const atoms = (value: string) => {
    if (typeof value !== "string" || !/^(0|-?[1-9]\d{0,77})$/.test(value))
      throw new Error("Invalid statement amount");
    return BigInt(value);
  };
  let balance = atoms(snapshot.openingAtoms),
    credits = 0n,
    debits = 0n;
  const ids = new Set<string>();
  let previous: StatementLine | undefined;
  for (const line of snapshot.lines) {
    const magnitude = atoms(line.amountAtoms);
    if (
      typeof line.entryId !== "string" ||
      !/^[a-f0-9-]{36}$/.test(line.entryId) ||
      ids.has(line.entryId) ||
      magnitude <= 0n ||
      !["DEBIT", "CREDIT"].includes(line.direction) ||
      !Number.isFinite(Date.parse(line.effectiveAt)) ||
      new Date(line.effectiveAt).toISOString() !== line.effectiveAt ||
      !Number.isFinite(Date.parse(line.postedAt)) ||
      new Date(line.postedAt).toISOString() !== line.postedAt ||
      line.effectiveAt < snapshot.periodStart ||
      line.effectiveAt >= snapshot.periodEnd ||
      line.postedAt > snapshot.capturedAt ||
      (previous !== undefined &&
        (line.effectiveAt < previous.effectiveAt ||
          (line.effectiveAt === previous.effectiveAt && line.entryId <= previous.entryId)))
    )
      throw new Error("Invalid statement line");
    ids.add(line.entryId);
    previous = line;
    if (line.direction === "CREDIT") {
      credits += magnitude;
      balance += magnitude;
    } else {
      debits += magnitude;
      balance -= magnitude;
    }
    if (atoms(line.balanceAtoms) !== balance) throw new Error("Statement running balance differs");
  }
  if (
    balance !== atoms(snapshot.closingAtoms) ||
    credits !== atoms(snapshot.creditAtoms) ||
    debits !== atoms(snapshot.debitAtoms)
  )
    throw new Error("Statement totals differ");
  return snapshot;
}
/** Decimal in currency major units, never a localized float. */
export function statementDecimal(atoms: string, currencyDigits: number): string {
  const value = BigInt(atoms),
    negative = value < 0n;
  const digits = currencyDigits + 4;
  const encoded = (negative ? -value : value).toString().padStart(digits + 1, "0");
  let fraction = encoded.slice(-digits);
  while (fraction.length > currencyDigits && fraction.endsWith("0"))
    fraction = fraction.slice(0, -1);
  return `${negative ? "-" : ""}${encoded.slice(0, -digits)}${fraction ? `.${fraction}` : ""}`;
}
export function statementCsvCell(value: string): string {
  // Text fields only. Canonical decimal numbers are emitted separately.
  const safe =
    /^\s*[=+\-@]/.test(value) || Array.from(value).some((character) => character.charCodeAt(0) < 32)
      ? `'${value}`
      : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
export function renderStatementCsv(snapshot: WalletStatementSnapshot, reference: string): Buffer {
  validateStatement(snapshot, statementHash(snapshot));
  if (!/^fnd_[a-f0-9]{40}$/.test(reference)) throw new Error("Invalid statement reference");
  const decimal = (value: string) => statementDecimal(value, snapshot.currencyDigits);
  const text = statementCsvCell;
  const calendar =
    snapshot.templateVersion === "wallet-csv-v2" ? snapshot.calendarPeriod : undefined;
  const calendarHeaders =
    calendar === undefined
      ? ""
      : ",account_time_zone,account_time_zone_version,period_start_local_date,period_end_local_date";
  const calendarCells =
    calendar === undefined
      ? []
      : [
          text(calendar.timeZone),
          String(calendar.timeZoneVersion),
          text(calendar.startDate),
          text(calendar.endDate),
        ];
  const header =
    "schema_version,document_reference,record_type,period_start_utc,period_end_utc,captured_at_utc,currency,entry_reference,effective_at_utc,posted_at_utc,direction,amount,balance" +
    calendarHeaders;
  const common = [
    calendar === undefined ? "1" : "2",
    text(reference),
    "",
    text(snapshot.periodStart),
    text(snapshot.periodEnd),
    text(snapshot.capturedAt),
    text(snapshot.currencyCode),
  ];
  const row = (kind: string, fields: string[]) =>
    [...common.slice(0, 2), text(kind), ...common.slice(3), ...fields, ...calendarCells].join(",");
  const rows = [
    header,
    row("OPENING", ["", "", "", "", "", decimal(snapshot.openingAtoms)]),
    ...snapshot.lines.map((line) =>
      row("MOVEMENT", [
        text(line.entryId),
        text(line.effectiveAt),
        text(line.postedAt),
        text(line.direction),
        decimal(line.amountAtoms),
        decimal(line.balanceAtoms),
      ]),
    ),
    row("CREDITS", ["", "", "", "", decimal(snapshot.creditAtoms), ""]),
    row("DEBITS", ["", "", "", "", decimal(snapshot.debitAtoms), ""]),
    row("CLOSING", ["", "", "", "", "", decimal(snapshot.closingAtoms)]),
  ];
  return Buffer.from(rows.join("\r\n") + "\r\n", "utf8");
}
