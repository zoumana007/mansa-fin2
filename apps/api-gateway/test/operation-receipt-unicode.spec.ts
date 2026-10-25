import "reflect-metadata";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  renderOperationReceiptPdf,
  renderUnicodeOperationReceiptPdf,
  OPERATION_RECEIPT_UNICODE_PDF_TEMPLATE,
} from "../src/financial-document/operation-receipt-pdf.js";
import {
  paymentReceiptFixture,
  transferReceiptFixture,
} from "./support/operation-receipt-fixture.js";

void test("historical v1 receipt bytes stay unchanged", async () => {
  const cases = [
    [paymentReceiptFixture(), "1c0786f429d4c6282077dc25df07265a8740e3375d4263f85aa101eb895c33ed"],
    [transferReceiptFixture(), "2e4da942224bc3b3d5ca65e672d9ff86f9c18e657836589663844ebc07e316a3"],
  ] as const;
  for (const [input, hash] of cases)
    assert.equal(
      createHash("sha256")
        .update(await renderOperationReceiptPdf(input))
        .digest("hex"),
      hash,
    );
});

void test("v2 embeds extended Latin deterministically without mutating receipt data", async () => {
  const payment = paymentReceiptFixture();
  payment.value.merchant.tradeName = "ƆƐ - Jɛgɛ ɲuman ŋ";
  const transfer = transferReceiptFixture();
  transfer.value.message = "Jɛgɛ - ƆƐ ɲ ŋ - Cafe\u0301";
  for (const input of [payment, transfer]) {
    const original = structuredClone(input);
    const bytes = await renderUnicodeOperationReceiptPdf(input);
    assert.deepEqual(await renderUnicodeOperationReceiptPdf(input), bytes);
    assert.deepEqual(input, original);
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    assert.equal(pdf.getProducer(), `Mansa ${OPERATION_RECEIPT_UNICODE_PDF_TEMPLATE}`);
    assert.equal(pdf.getPageCount(), 2);
  }
});

void test("v2 rejects uncovered scripts, emoji, format controls and inconsistent totals", async () => {
  for (const name of ["Commerce 🧾", "ش", "ߒ", "Commerce\u202E", "Commerce\u0000"]) {
    const input = paymentReceiptFixture();
    input.value.merchant.tradeName = name;
    await assert.rejects(renderUnicodeOperationReceiptPdf(input), /police du reçu/);
  }
  const input = paymentReceiptFixture();
  input.value.totalAmount = "12601";
  await assert.rejects(renderUnicodeOperationReceiptPdf(input));
});

void test("canonically equivalent names produce identical v2 copies", async () => {
  const composed = paymentReceiptFixture();
  composed.value.merchant.tradeName = "Café Jɛgɛ";
  const decomposed = structuredClone(composed);
  decomposed.value.merchant.tradeName = "Cafe\u0301 Jɛgɛ";
  assert.deepEqual(
    await renderUnicodeOperationReceiptPdf(composed),
    await renderUnicodeOperationReceiptPdf(decomposed),
  );
});
