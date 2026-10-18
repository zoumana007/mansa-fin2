import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import {
  renderWalletStatementPdf,
  WALLET_PDF_TEMPLATE,
  renderArchiveReadyWalletStatementPdf,
  WALLET_ARCHIVE_PDF_TEMPLATE,
} from "../src/financial-document/wallet-statement-pdf.js";
import {
  renderStatementCsv,
  statementHash,
} from "../src/financial-document/wallet-statement-policy.js";
import { WalletStatementController } from "../src/financial-document/wallet-statement.controller.js";
import { MFA_REQUIRED_KEY, REQUIRED_PERMISSIONS_KEY } from "../src/security/access.decorators.js";
import { walletStatementFixture } from "./support/wallet-statement-fixture.js";

void test("private Wallet PDF paginates exact frozen movements and renders reproducible bytes without issuing an artifact", async () => {
  const snapshot = walletStatementFixture(),
    hash = statementHash(snapshot),
    reference = `fnd_${"a".repeat(40)}`;
  const bytes = await renderWalletStatementPdf(snapshot, hash, reference);
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    "3527d872a2472911082a9b0088172e7dcfae383c0575657b92e352cdd14eb270",
  );
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.getPageCount() >= 3);
  assert.equal(pdf.getAuthor(), "Mansa");
  assert.equal(pdf.getProducer(), `Mansa ${WALLET_PDF_TEMPLATE}`);
  assert.equal(pdf.getCreationDate()?.toISOString(), snapshot.capturedAt);
  assert.ok(pdf.getPages().every((page) => page.getWidth() > page.getHeight()));
  assert.deepEqual(
    await renderWalletStatementPdf(structuredClone(snapshot), hash, reference),
    bytes,
  );
  assert.match(renderStatementCsv(snapshot, reference).toString(), /50\.5/);
  assert.equal(snapshot.templateVersion, "wallet-csv-v1");
});
void test("empty and large exact balances render; corrupt or wrong-scope metadata cannot become a PDF", async () => {
  const empty = walletStatementFixture(0);
  assert.equal(
    (
      await PDFDocument.load(
        await renderWalletStatementPdf(empty, statementHash(empty), `fnd_${"b".repeat(40)}`),
      )
    ).getPageCount(),
    1,
  );
  const large = walletStatementFixture(1);
  const last = large.lines[0];
  assert.ok(last);
  // Keep the documented 78-digit snapshot bound while exercising wrapped balances.
  large.openingAtoms = "8".repeat(78);
  last.balanceAtoms = (BigInt(large.openingAtoms) + BigInt(last.amountAtoms)).toString();
  large.closingAtoms = last.balanceAtoms;
  assert.equal(
    (
      await PDFDocument.load(
        await renderWalletStatementPdf(large, statementHash(large), `fnd_${"c".repeat(40)}`),
      )
    ).getPageCount(),
    1,
  );
  await assert.rejects(
    renderWalletStatementPdf(large, "f".repeat(64), `fnd_${"c".repeat(40)}`),
    /fingerprint/,
  );
  await assert.rejects(
    renderWalletStatementPdf(empty, statementHash(empty), "../../bad"),
    /reference/,
  );
  const changed = structuredClone(empty);
  changed.closingAtoms = "0";
  await assert.rejects(
    renderWalletStatementPdf(changed, statementHash(changed), `fnd_${"c".repeat(40)}`),
    /totals/,
  );
});
void test("PDF route keeps the same dedicated self export permission and class MFA", () => {
  assert.equal(Reflect.getMetadata(MFA_REQUIRED_KEY, WalletStatementController), true);
  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      Reflect.get(WalletStatementController.prototype, "pdf"),
    ),
    ["statement.export.self"],
  );
});

void test("archive-ready private PDF has a separate reproducible template without claiming official or completed archival issuance", async () => {
  const snapshot = walletStatementFixture();
  const hash = statementHash(snapshot),
    reference = `fnd_${"a".repeat(40)}`;
  const before = structuredClone(snapshot);
  const bytes = await renderArchiveReadyWalletStatementPdf(snapshot, hash, reference);
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  assert.equal(pdf.getProducer(), `Mansa ${WALLET_ARCHIVE_PDF_TEMPLATE}`);
  assert.match(pdf.getSubject() ?? "", /non signée/);
  assert.ok(!(pdf.getSubject() ?? "").includes("non archivée"));
  assert.match(pdf.getSubject() ?? "", /ne constitue pas une attestation officielle/);
  assert.equal(pdf.getCreationDate()?.toISOString(), snapshot.capturedAt);
  assert.equal(
    pdf.getPageCount(),
    (
      await PDFDocument.load(await renderWalletStatementPdf(snapshot, hash, reference))
    ).getPageCount(),
  );
  assert.deepEqual(await renderArchiveReadyWalletStatementPdf(snapshot, hash, reference), bytes);
  assert.notDeepEqual(await renderWalletStatementPdf(snapshot, hash, reference), bytes);
  assert.deepEqual(snapshot, before);
});

void test("archive-ready rendering keeps exact extreme values and rejects invalid sources before producing bytes", async () => {
  const empty = walletStatementFixture(0),
    reference = `fnd_${"c".repeat(40)}`;
  assert.equal(
    (
      await PDFDocument.load(
        await renderArchiveReadyWalletStatementPdf(empty, statementHash(empty), reference),
      )
    ).getPageCount(),
    1,
  );
  const large = walletStatementFixture(1);
  const line = large.lines[0];
  assert.ok(line);
  large.openingAtoms = "8".repeat(78);
  line.balanceAtoms = (BigInt(large.openingAtoms) + BigInt(line.amountAtoms)).toString();
  large.closingAtoms = line.balanceAtoms;
  assert.equal(
    (
      await PDFDocument.load(
        await renderArchiveReadyWalletStatementPdf(large, statementHash(large), reference),
      )
    ).getPageCount(),
    1,
  );
  await assert.rejects(
    renderArchiveReadyWalletStatementPdf(large, "f".repeat(64), reference),
    /fingerprint/,
  );
  await assert.rejects(
    renderArchiveReadyWalletStatementPdf(empty, statementHash(empty), "../other"),
    /reference/,
  );
});
