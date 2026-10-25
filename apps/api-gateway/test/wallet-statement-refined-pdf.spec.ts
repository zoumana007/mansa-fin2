import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { PDFArray, PDFDocument, PDFRawStream, type PDFPage } from "pdf-lib";
import { walletStatementFixture } from "./support/wallet-statement-fixture.js";
import {
  renderStatementCsv,
  statementHash,
  type WalletStatementSnapshot,
} from "../src/financial-document/wallet-statement-policy.js";
import { renderPortraitWalletStatementPdf } from "../src/financial-document/wallet-statement-portrait-pdf.js";
import {
  renderRefinedWalletStatementPdf,
  WALLET_REFINED_PDF_TEMPLATE,
} from "../src/financial-document/wallet-statement-refined-pdf.js";
import {
  walletArchivePresentation,
  walletArchiveKey,
  validateWalletArchiveVersion,
  PRIVATE_WALLET_REFINED_ARCHIVE_REASON,
} from "../src/financial-document/wallet-statement-archive-policy.js";

function refined(count = 4): WalletStatementSnapshot {
  return { ...walletStatementFixture(count), pdfPresentation: WALLET_REFINED_PDF_TEMPLATE };
}
const reference = `fnd_${"a".repeat(40)}`;
// pdf-lib writes standard-font drawText calls as hexadecimal Tj strings in Flate streams.
function text(page: PDFPage): string {
  const contents = page.node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
  return streams
    .map((ref) => {
      const stream = page.doc.context.lookup(ref);
      assert.ok(stream instanceof PDFRawStream);
      const decoded = inflateSync(stream.getContents()).toString();
      return [...decoded.matchAll(/<([0-9A-Fa-f]+)> Tj/g)]
        .map((match) => Buffer.from(match[1] ?? "", "hex").toString("latin1"))
        .join("\n");
    })
    .join("\n");
}
void test("refined PDF separates human operations from complete technical evidence without losing rows", async () => {
  for (const count of [0, 4, 40]) {
    const snapshot = refined(count),
      hash = statementHash(snapshot);
    const bytes = await renderRefinedWalletStatementPdf(snapshot, hash, reference);
    assert.deepEqual(
      await renderRefinedWalletStatementPdf(structuredClone(snapshot), hash, reference),
      bytes,
    );
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    assert.equal(pdf.getProducer(), `Mansa ${WALLET_REFINED_PDF_TEMPLATE}`);
    assert.equal(pdf.getPages()[0]?.getWidth(), 595.28);
    const labels = pdf.getPages().map(text);
    const annex = labels.findIndex((label) => label.includes("Informations du relevé"));
    assert.ok(annex >= 1);
    const main = labels.slice(0, annex).join("\n"),
      evidence = labels.slice(annex).join("\n");
    assert.equal((main.match(/Entrée sur le compte/g) ?? []).length, count);
    assert.equal((evidence.match(/Écriture :/g) ?? []).length, count);
    assert.ok(!main.includes(hash) && !main.includes(reference));
    assert.ok(evidence.includes(hash) && evidence.includes(reference));
    for (const row of snapshot.lines) {
      assert.ok(!main.includes(row.entryId));
      assert.ok(
        evidence.includes(row.entryId) &&
          evidence.includes(row.effectiveAt) &&
          evidence.includes(row.postedAt),
      );
    }
    assert.deepEqual(snapshot, refined(count));
  }
});
void test("refined model preserves historical renderers, CSV, exact milliseconds and extreme values", async () => {
  const old = walletStatementFixture(1),
    snapshot = refined(1);
  assert.deepEqual(renderStatementCsv(old, reference), renderStatementCsv(snapshot, reference));
  await assert.rejects(
    renderPortraitWalletStatementPdf(snapshot, statementHash(snapshot), reference),
    /presentation/,
  );
  await assert.rejects(
    renderRefinedWalletStatementPdf(old, statementHash(old), reference),
    /presentation/,
  );
  await assert.rejects(
    renderRefinedWalletStatementPdf(snapshot, "b".repeat(64), reference),
    /fingerprint/,
  );
  await assert.rejects(
    renderRefinedWalletStatementPdf(snapshot, statementHash(snapshot), "bad"),
    /reference/,
  );
  const row = snapshot.lines[0];
  assert.ok(row);
  snapshot.openingAtoms = "0";
  snapshot.closingAtoms =
    snapshot.creditAtoms =
    row.amountAtoms =
    row.balanceAtoms =
      "9".repeat(78);
  row.effectiveAt = "2026-01-01T00:01:02.123Z";
  const pdf = await PDFDocument.load(
    await renderRefinedWalletStatementPdf(snapshot, statementHash(snapshot), reference),
  );
  assert.equal(pdf.getPageCount(), 2);
  const first = pdf.getPages()[0];
  assert.ok(first);
  assert.match(text(first), /00:01:02.123/);
  assert.ok(pdf.getPages().map(text).join("\n").includes(row.effectiveAt));
});
void test("refined archive model, reason, storage key and capture are bound; v4 cannot substitute", () => {
  const snapshot = refined(),
    documentId = "11111111-1111-4111-8111-111111111111",
    hash = "a".repeat(64);
  assert.deepEqual(walletArchivePresentation(snapshot), {
    templateVersion: WALLET_REFINED_PDF_TEMPLATE,
    reason: PRIVATE_WALLET_REFINED_ARCHIVE_REASON,
  });
  const version = {
    documentId,
    versionNumber: 1,
    templateVersion: WALLET_REFINED_PDF_TEMPLATE,
    locale: "fr-FR",
    contentHash: hash,
    artifactStorageKey: walletArchiveKey(documentId, hash, WALLET_REFINED_PDF_TEMPLATE),
    artifactContentType: "application/pdf",
    artifactByteSize: 100n,
    generatedAt: new Date(snapshot.capturedAt),
    reason: PRIVATE_WALLET_REFINED_ARCHIVE_REASON,
  };
  assert.equal(
    validateWalletArchiveVersion(
      version,
      documentId,
      snapshot.capturedAt,
      WALLET_REFINED_PDF_TEMPLATE,
    ).byteSize,
    100,
  );
  assert.throws(() =>
    validateWalletArchiveVersion(
      { ...version, reason: "PRIVATE_WALLET_PDF_ARCHIVE_V3" },
      documentId,
      snapshot.capturedAt,
      WALLET_REFINED_PDF_TEMPLATE,
    ),
  );
  assert.throws(() =>
    validateWalletArchiveVersion(
      version,
      documentId,
      snapshot.capturedAt,
      "wallet-private-portrait-pdf-v4",
    ),
  );
});
