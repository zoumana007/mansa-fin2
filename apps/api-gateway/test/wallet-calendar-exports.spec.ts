import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { walletStatementFixture } from "./support/wallet-statement-fixture.js";
import {
  renderStatementCsv,
  statementHash,
  validateStatement,
} from "../src/financial-document/wallet-statement-policy.js";
import {
  renderCalendarWalletStatementPdf,
  renderWalletStatementPdf,
  renderArchiveReadyWalletStatementPdf,
  WALLET_CALENDAR_PDF_TEMPLATE,
} from "../src/financial-document/wallet-statement-pdf.js";
import {
  walletArchiveKey,
  walletArchivePresentation,
  validateWalletArchiveVersion,
  PRIVATE_WALLET_CALENDAR_ARCHIVE_REASON,
} from "../src/financial-document/wallet-statement-archive-policy.js";

function calendarFixture() {
  const snapshot = walletStatementFixture();
  snapshot.templateVersion = "wallet-csv-v2";
  snapshot.periodStart = "2025-12-31T23:00:00.000Z";
  snapshot.periodEnd = "2026-01-31T23:00:00.000Z";
  snapshot.calendarPeriod = {
    rule: "ACCOUNT_CALENDAR_V1",
    timeZone: "Europe/Paris",
    timeZoneVersion: 2,
    startDate: "2026-01-01",
    endDate: "2026-02-01",
    request: { type: "MONTH", anchorDate: "2026-01-15" },
  };
  return snapshot;
}

void test("CSV v2 appends frozen calendar evidence without changing exact amounts, UTC lines or the legacy CSV", () => {
  const snapshot = calendarFixture();
  const csv = renderStatementCsv(snapshot, `fnd_${"a".repeat(40)}`).toString();
  const rows = csv.trim().split("\r\n");
  assert.equal(rows.length, snapshot.lines.length + 5);
  assert.ok(rows.every((row) => row.split(",").length === 17));
  assert.match(
    csv,
    /account_time_zone,account_time_zone_version,period_start_local_date,period_end_local_date/,
  );
  assert.match(csv, /50\.5/);
  assert.match(csv, /"2025-12-31T23:00:00.000Z"/);
  assert.ok(
    rows
      .slice(1)
      .every(
        (row) =>
          row.startsWith("2,") && row.endsWith(',"Europe/Paris",2,"2026-01-01","2026-02-01"'),
      ),
  );
  const old = { ...snapshot, templateVersion: "wallet-csv-v1" as const };
  const legacy = renderStatementCsv(old, `fnd_${"a".repeat(40)}`).toString();
  assert.ok(
    legacy
      .trim()
      .split("\r\n")
      .every((row) => row.split(",").length === 13),
  );
  assert.ok(!legacy.includes("account_time_zone"));
  assert.match(legacy, /\r\n1,/);
});

void test("calendar PDF uses a separate reproducible model and refuses a silent legacy renderer downgrade", async () => {
  const snapshot = calendarFixture();
  const hash = statementHash(snapshot),
    reference = `fnd_${"a".repeat(40)}`;
  const bytes = await renderCalendarWalletStatementPdf(snapshot, hash, reference);
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  assert.equal(pdf.getProducer(), `Mansa ${WALLET_CALENDAR_PDF_TEMPLATE}`);
  assert.ok(pdf.getPageCount() >= 3);
  assert.deepEqual(
    await renderCalendarWalletStatementPdf(structuredClone(snapshot), hash, reference),
    bytes,
  );
  await assert.rejects(renderWalletStatementPdf(snapshot, hash, reference), /presentation/);
  await assert.rejects(
    renderArchiveReadyWalletStatementPdf(snapshot, hash, reference),
    /presentation/,
  );
  const old = walletStatementFixture();
  await assert.rejects(
    renderCalendarWalletStatementPdf(old, statementHash(old), reference),
    /presentation/,
  );
  const invalid = { ...snapshot, calendarPeriod: undefined };
  assert.throws(() => validateStatement(invalid, statementHash(invalid)), /contract/);
});

void test("calendar archives bind model, reason, key and captured date without permitting legacy substitution", () => {
  const snapshot = calendarFixture(),
    documentId = "11111111-1111-4111-8111-111111111111",
    hash = "a".repeat(64);
  assert.deepEqual(walletArchivePresentation(snapshot), {
    templateVersion: WALLET_CALENDAR_PDF_TEMPLATE,
    reason: PRIVATE_WALLET_CALENDAR_ARCHIVE_REASON,
  });
  const version = {
    documentId,
    versionNumber: 1,
    templateVersion: WALLET_CALENDAR_PDF_TEMPLATE,
    locale: "fr-FR",
    contentHash: hash,
    artifactStorageKey: walletArchiveKey(documentId, hash, WALLET_CALENDAR_PDF_TEMPLATE),
    artifactContentType: "application/pdf",
    artifactByteSize: 100n,
    generatedAt: new Date(snapshot.capturedAt),
    reason: PRIVATE_WALLET_CALENDAR_ARCHIVE_REASON,
  };
  assert.equal(
    validateWalletArchiveVersion(
      version,
      documentId,
      snapshot.capturedAt,
      WALLET_CALENDAR_PDF_TEMPLATE,
    ).byteSize,
    100,
  );
  assert.throws(() => validateWalletArchiveVersion(version, documentId, snapshot.capturedAt));
  for (const change of [
    { templateVersion: "wallet-private-pdf-v2" },
    { reason: "PRIVATE_WALLET_PDF_ARCHIVE_V1" },
    { artifactStorageKey: walletArchiveKey(documentId, hash) },
  ])
    assert.throws(() =>
      validateWalletArchiveVersion(
        { ...version, ...change },
        documentId,
        snapshot.capturedAt,
        WALLET_CALENDAR_PDF_TEMPLATE,
      ),
    );
});
