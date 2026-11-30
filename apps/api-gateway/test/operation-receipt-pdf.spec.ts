import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { PDFDict, PDFDocument, PDFName, PDFString } from "pdf-lib";
import {
  renderOperationReceiptPdf,
  OPERATION_RECEIPT_PDF_TEMPLATE,
  formatOperationReceiptAmount,
} from "../src/financial-document/operation-receipt-pdf.js";
import {
  paymentReceiptFixture,
  transferReceiptFixture,
} from "./support/operation-receipt-fixture.js";
import { PaymentController } from "../src/payment/payment.controller.js";
import { TransferController } from "../src/transfer/transfer.controller.js";
import type { PaymentService } from "../src/payment/payment.service.js";
import type { TransferService } from "../src/transfer/transfer.service.js";
import type { AuthenticatedRequest } from "../src/security/authenticated-request.js";
import { REQUIRED_PERMISSIONS_KEY } from "../src/security/access.decorators.js";

void test("payment and transfer copies are deterministic, branded, private, and have verification links", async () => {
  for (const input of [paymentReceiptFixture(), transferReceiptFixture()]) {
    const original = structuredClone(input),
      bytes = await renderOperationReceiptPdf(input);
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    assert.equal(pdf.getProducer(), `Mansa ${OPERATION_RECEIPT_PDF_TEMPLATE}`);
    assert.equal(pdf.getPageCount(), 2);
    assert.ok(pdf.getPages()[1]?.node.Annots());
    const annotations = pdf.getPages()[1]?.node.Annots();
    assert.ok(annotations);
    const annotation = pdf.context.lookup(annotations.get(0), PDFDict);
    const action = annotation.lookup(PDFName.of("A"), PDFDict);
    assert.equal(
      action.lookup(PDFName.of("URI"), PDFString).decodeText(),
      input.value.verificationPayload,
    );
    assert.deepEqual(await renderOperationReceiptPdf(input), bytes);
    assert.deepEqual(input, original);
  }
});
void test("receipt PDFs reject inconsistent money, unsafe verification, invalid identity and unsupported glyphs", async () => {
  assert.equal(formatOperationReceiptAmount("12345", "EUR"), "123,45");
  assert.equal(formatOperationReceiptAmount("12345", "KWD"), "12,345");
  assert.equal(
    formatOperationReceiptAmount("9223372036854775807", "XOF"),
    "9 223 372 036 854 775 807",
  );
  for (const patch of [
    { totalAmount: "12601" },
    { amount: "1e4" },
    { feeAmount: "-1" },
    { status: "FAILED" },
    { reference: "bad\nheader" },
    { issuedAt: new Date("invalid") },
    { verificationPayload: "https://evil.test/" },
  ]) {
    const input = paymentReceiptFixture();
    Object.assign(input.value, patch);
    await assert.rejects(renderOperationReceiptPdf(input));
  }
  const unicode = paymentReceiptFixture();
  unicode.value.merchant.tradeName = "Commerce 🧾";
  await assert.rejects(renderOperationReceiptPdf(unicode), /police PDF/);
  const long = transferReceiptFixture();
  long.value.message = "Message de consultation.\n".repeat(200);
  assert.ok((await PDFDocument.load(await renderOperationReceiptPdf(long))).getPageCount() > 2);
});
void test("PDF routes reuse owner-scoped reads and cannot render an unauthorized receipt", async () => {
  const actor = "33333333-3333-4333-8333-333333333333";
  const request = { authentication: { userId: actor } } as AuthenticatedRequest;
  const payment = paymentReceiptFixture(),
    transfer = transferReceiptFixture();
  const p = new PaymentController({
    getSelfReceipt: (id: string, user: string) => {
      assert.equal(id, payment.value.id);
      assert.equal(user, actor);
      return Promise.resolve(payment.value);
    },
  } as unknown as PaymentService);
  const t = new TransferController({
    getSelfReceipt: (id: string, user: string) => {
      assert.equal(id, transfer.value.id);
      assert.equal(user, actor);
      return Promise.resolve(transfer.value);
    },
  } as unknown as TransferService);
  assert.equal(
    (await p.receiptPdf(payment.value.id, request)).getHeaders().type,
    "application/pdf",
  );
  assert.equal(
    (await t.receiptPdf(transfer.value.id, request)).getHeaders().type,
    "application/pdf",
  );
  for (const ControllerClass of [PaymentController, TransferController]) {
    const method: unknown = Object.getOwnPropertyDescriptor(
      ControllerClass.prototype,
      "receiptPdf",
    )?.value;
    assert.equal(typeof method, "function");
    if (typeof method === "function")
      assert.ok(Reflect.getMetadata(REQUIRED_PERMISSIONS_KEY, method));
  }
  const denied = new PaymentController({
    getSelfReceipt: () => Promise.reject(new Error("Not found")),
  } as unknown as PaymentService);
  await assert.rejects(denied.receiptPdf(payment.value.id, request), /Not found/);
});
