import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  renderWalletStatementPdf,
  WALLET_PDF_TEMPLATE,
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
