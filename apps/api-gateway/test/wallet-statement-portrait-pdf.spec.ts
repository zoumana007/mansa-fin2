import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { walletStatementFixture } from "./support/wallet-statement-fixture.js";
import {
  statementHash,
  renderStatementCsv,
  validateStatement,
  type WalletStatementSnapshot,
} from "../src/financial-document/wallet-statement-policy.js";
import {
  renderPortraitWalletStatementPdf,
  statementHumanAmount,
  statementHumanDate,
  WALLET_PORTRAIT_PDF_TEMPLATE,
} from "../src/financial-document/wallet-statement-portrait-pdf.js";
import {
  renderWalletStatementPdf,
  renderArchiveReadyWalletStatementPdf,
} from "../src/financial-document/wallet-statement-pdf.js";
import {
  walletArchivePresentation,
  walletArchiveKey,
  validateWalletArchiveVersion,
  PRIVATE_WALLET_PORTRAIT_ARCHIVE_REASON,
} from "../src/financial-document/wallet-statement-archive-policy.js";

function portrait(count = 4): WalletStatementSnapshot {
  return { ...walletStatementFixture(count), pdfPresentation: WALLET_PORTRAIT_PDF_TEMPLATE };
}
const reference = `fnd_${"a".repeat(40)}`;
void test("v4 approved brand bytes are pinned independently from future Client branding changes", async () => {
  const logo = await readFile(
    new URL("../src/financial-document/assets/mansa-statement-mark-v4.png", import.meta.url),
  );
  assert.equal(
    createHash("sha256").update(logo).digest("hex"),
    "31dee88420c3aef1254afbb0a2ea982863e3f6962122f94b27dce20fbd09b09f",
  );
});
void test("portrait PDF pins its model, embeds the approved logo, is deterministic and paginates", async () => {
  for (const count of [0, 4, 40]) {
    const snapshot = portrait(count),
      hash = statementHash(snapshot);
    const bytes = await renderPortraitWalletStatementPdf(snapshot, hash, reference);
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    assert.equal(pdf.getProducer(), `Mansa ${WALLET_PORTRAIT_PDF_TEMPLATE}`);
    assert.equal(pdf.getPages()[0]?.getWidth(), 595.28);
    assert.equal(pdf.getPageCount(), count <= 4 ? 1 : 5);
    assert.deepEqual(await renderPortraitWalletStatementPdf(snapshot, hash, reference), bytes);
    assert.deepEqual(snapshot, portrait(count));
  }
});
void test("human labels keep exact money and civil dates without host timezone shifts", () => {
  assert.equal(statementHumanDate("2026-10-21"), "21 octobre 2026");
  assert.equal(statementHumanDate("2026-10-21T23:59:59.123Z", true), "21 oct. 2026");
  assert.equal(
    statementHumanAmount("123456789012345678901234567890", 4),
    "1 234 567 890 123 456 789 012,3456789",
  );
  assert.equal(statementHumanAmount("-1010000", 2), "-1,01");
  assert.equal(statementHumanAmount("0", 0), "0");
});
void test("portrait model cannot silently change historical PDFs or CSV bytes", async () => {
  const old = walletStatementFixture(4),
    snapshot = portrait();
  assert.deepEqual(renderStatementCsv(old, reference), renderStatementCsv(snapshot, reference));
  await assert.rejects(
    renderPortraitWalletStatementPdf(old, statementHash(old), reference),
    /presentation/,
  );
  await assert.rejects(
    renderWalletStatementPdf(snapshot, statementHash(snapshot), reference),
    /presentation/,
  );
  await assert.rejects(
    renderArchiveReadyWalletStatementPdf(snapshot, statementHash(snapshot), reference),
    /presentation/,
  );
  await assert.rejects(
    renderPortraitWalletStatementPdf(snapshot, "b".repeat(64), reference),
    /fingerprint/,
  );
  await assert.rejects(
    renderPortraitWalletStatementPdf(snapshot, statementHash(snapshot), "bad"),
    /reference/,
  );
  const bad = { ...snapshot, pdfPresentation: "unapproved" };
  assert.throws(() => validateStatement(bad, statementHash(bad)), /contract/);
});
void test("portrait archive binds model, reason, key and snapshot capture", () => {
  const snapshot = portrait(),
    documentId = "11111111-1111-4111-8111-111111111111",
    hash = "a".repeat(64);
  assert.deepEqual(walletArchivePresentation(snapshot), {
    templateVersion: WALLET_PORTRAIT_PDF_TEMPLATE,
    reason: PRIVATE_WALLET_PORTRAIT_ARCHIVE_REASON,
  });
  const version = {
    documentId,
    versionNumber: 1,
    templateVersion: WALLET_PORTRAIT_PDF_TEMPLATE,
    locale: "fr-FR",
    reason: PRIVATE_WALLET_PORTRAIT_ARCHIVE_REASON,
    contentHash: hash,
    artifactStorageKey: walletArchiveKey(documentId, hash, WALLET_PORTRAIT_PDF_TEMPLATE),
    artifactContentType: "application/pdf",
    artifactByteSize: 100n,
    generatedAt: new Date(snapshot.capturedAt),
  };
  assert.equal(
    validateWalletArchiveVersion(
      version,
      documentId,
      snapshot.capturedAt,
      WALLET_PORTRAIT_PDF_TEMPLATE,
    ).byteSize,
    100,
  );
  assert.throws(() =>
    validateWalletArchiveVersion(
      { ...version, reason: "PRIVATE_WALLET_PDF_ARCHIVE_V1" },
      documentId,
      snapshot.capturedAt,
      WALLET_PORTRAIT_PDF_TEMPLATE,
    ),
  );
  assert.throws(() => validateWalletArchiveVersion(version, documentId, snapshot.capturedAt));
});
void test("78-digit balances remain exact and render without a numeric conversion", async () => {
  const snapshot = portrait(1);
  snapshot.openingAtoms = "0";
  snapshot.closingAtoms = snapshot.creditAtoms = "9".repeat(78);
  const row = snapshot.lines[0];
  assert.ok(row);
  row.amountAtoms = row.balanceAtoms = snapshot.closingAtoms;
  const bytes = await renderPortraitWalletStatementPdf(
    snapshot,
    statementHash(snapshot),
    reference,
  );
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
});
