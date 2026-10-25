import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { validate } from "class-validator";
import {
  CreateWalletStatementDto,
  WalletStatementController,
} from "../src/financial-document/wallet-statement.controller.js";
import { MFA_REQUIRED_KEY, REQUIRED_PERMISSIONS_KEY } from "../src/security/access.decorators.js";
import {
  renderStatementCsv,
  statementContentHash,
  statementCsvCell,
  statementDecimal,
  statementHash,
  statementPeriod,
  validateStatement,
  type WalletStatementSnapshot,
} from "../src/financial-document/wallet-statement-policy.js";

const snapshot: WalletStatementSnapshot = {
  kind: "WALLET_LEDGER_STATEMENT_V1",
  version: 1,
  templateVersion: "wallet-csv-v1",
  requestHash: "a".repeat(64),
  walletId: "00000000-0000-4000-8000-000000000001",
  userId: "00000000-0000-4000-8000-000000000002",
  currencyCode: "XOF",
  currencyDigits: 0,
  countryCode: "ML",
  environment: "SANDBOX",
  periodStart: "2026-01-01T00:00:00.000Z",
  periodEnd: "2026-02-01T00:00:00.000Z",
  capturedAt: "2026-10-01T00:00:00.000Z",
  openingAtoms: "-5000",
  closingAtoms: "5000",
  creditAtoms: "15000",
  debitAtoms: "5000",
  lines: [
    {
      entryId: "00000000-0000-4000-8000-000000000011",
      direction: "CREDIT",
      amountAtoms: "15000",
      balanceAtoms: "10000",
      effectiveAt: "2026-01-10T00:00:00.000Z",
      postedAt: "2026-01-11T00:00:00.000Z",
    },
    {
      entryId: "00000000-0000-4000-8000-000000000012",
      direction: "DEBIT",
      amountAtoms: "5000",
      balanceAtoms: "5000",
      effectiveAt: "2026-01-12T00:00:00.000Z",
      postedAt: "2026-01-13T00:00:00.000Z",
    },
  ],
};
void test("statement snapshot reconciles exact opening, movements and closing and hashes independent of JSON key order", () => {
  assert.deepEqual(validateStatement(snapshot, statementHash(snapshot)), snapshot);
  assert.equal(
    statementHash(Object.fromEntries(Object.entries(snapshot).reverse())),
    statementHash(snapshot),
  );
  for (const mutate of [
    (s: WalletStatementSnapshot) => {
      s.closingAtoms = "5001";
    },
    (s: WalletStatementSnapshot) => {
      s.lines.reverse();
    },
    (s: WalletStatementSnapshot) => {
      s.lines.push(...s.lines);
    },
    (s: WalletStatementSnapshot) => {
      s.periodEnd = "2026-01-10T00:00:00.000Z";
    },
    (s: WalletStatementSnapshot) => {
      const line = s.lines[0];
      assert.ok(line);
      line.postedAt = "2027-01-01T00:00:00.000Z";
    },
    (s: WalletStatementSnapshot) => {
      const first = snapshot.lines[0];
      assert.ok(first);
      s.lines = Array.from({ length: 5001 }, () => structuredClone(first));
    },
  ]) {
    const changed = structuredClone(snapshot);
    mutate(changed);
    assert.throws(() => validateStatement(changed, statementHash(changed)));
  }
  assert.throws(() => validateStatement(snapshot, "b".repeat(64)));
});
void test("CSV preserves exact machine decimals, versioned headers and formula-safe text without financial Number conversion", () => {
  const bytes = renderStatementCsv(snapshot, `fnd_${"a".repeat(40)}`);
  const rows = bytes.toString("utf8").trim().split("\r\n");
  assert.equal(rows.length, 7);
  assert.ok(rows.every((row) => row.split(",").length === 13));
  assert.match(bytes.toString(), /,1\.5,1\r\n/);
  assert.match(bytes.toString(), /,0\.5,0\.5\r\n/);
  assert.equal(statementDecimal("-5000", 0), "-0.5");
  assert.equal(statementDecimal("505000", 2), "0.505");
  assert.equal(statementDecimal("500001", 3), "0.0500001");
  assert.equal(statementDecimal("90071992547409935000", 0), "9007199254740993.5");
  for (const value of ["=SUM(1)", "+cmd", "-cmd", "@cmd", "  =cmd", "\t=cmd"])
    assert.ok(statementCsvCell(value).startsWith("\"'"));
  assert.equal(statementCsvCell('A"B'), '"A""B"');
  assert.match(statementContentHash(bytes), /^[a-f0-9]{64}$/);
  assert.deepEqual(renderStatementCsv(structuredClone(snapshot), `fnd_${"a".repeat(40)}`), bytes);
});
void test("UTC intervals are explicit and bounded; invalid dates and future or empty periods are refused", () => {
  statementPeriod(snapshot.periodStart, snapshot.periodEnd, new Date(snapshot.capturedAt));
  for (const [start, end] of [
    [snapshot.periodEnd, snapshot.periodStart],
    [snapshot.periodStart, snapshot.periodStart],
    ["2026-02-30T00:00:00.000Z", snapshot.periodEnd],
    ["2024-01-01T00:00:00.000Z", snapshot.periodEnd],
    [snapshot.periodStart, "2027-01-01T00:00:00.000Z"],
    ["2026-01-01", snapshot.periodEnd],
  ] as const)
    assert.throws(() => statementPeriod(start, end, new Date(snapshot.capturedAt)));
});
void test("statement routes require dedicated self permissions and MFA; request cannot submit monetary data", async () => {
  assert.equal(Reflect.getMetadata(MFA_REQUIRED_KEY, WalletStatementController), true);
  for (const [method, code] of [
    ["request", "statement.generate.self"],
    ["abandon", "statement.generate.self"],
    ["read", "statement.read.self"],
    ["csv", "statement.export.self"],
  ] as const)
    assert.deepEqual(
      Reflect.getMetadata(
        REQUIRED_PERMISSIONS_KEY,
        Reflect.get(WalletStatementController.prototype, method),
      ),
      [code],
    );
  const input = Object.assign(new CreateWalletStatementDto(), {
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    requestKey: "00000000-0000-4000-8000-000000000003",
    amount: "1",
  });
  assert.ok(
    (await validate(input, { whitelist: true, forbidNonWhitelisted: true })).some(
      (error) => error.property === "amount",
    ),
  );
});
