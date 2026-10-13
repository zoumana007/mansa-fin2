import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { StreamableFile } from "@nestjs/common";
import { TontineController } from "../src/tontine/tontine.controller.js";
import {
  renderTontineReceiptPdf,
  parseTontineReceipt,
  formatReceiptAmount,
} from "../src/tontine/tontine-receipt-pdf.js";
import { payoutSnapshotHash } from "../src/tontine/tontine-payout-policy.js";
import { serializeBigInts } from "../src/http/bigint-json.interceptor.js";

const snapshot = {
  payoutReference: "tnpay_test",
  tontineReference: "tnt_test",
  roundNumber: 1,
  grossAmount: "20000",
  feeAmount: "400",
  taxAmount: "40",
  netAmount: "19560",
  allocationBps: 7500,
  amountReceived: "14670",
  ledgerTransactionId: "ledger-test",
  paidAt: "2026-10-09T12:00:00.000Z",
};

void test("receipt PDF is a readable single-page document with a confirmed financial snapshot", async () => {
  const bytes = await renderTontineReceiptPdf({
    publicReference: "fnd_test",
    currencyCode: "XOF",
    countryCode: "ML",
    sourceSnapshot: snapshot,
    sourceSnapshotHash: payoutSnapshotHash(snapshot),
  });
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(pdf.getTitle(), "Reçu de distribution Tontine Mansa");
  assert.equal(pdf.getPage(0).getWidth(), 595.28);
});

void test("receipt amounts retain exact precision and ISO currency decimals", () => {
  assert.equal(formatReceiptAmount("14670", "XOF"), "14 670 XOF");
  assert.equal(formatReceiptAmount("12345", "EUR"), "123,45 EUR");
  assert.equal(formatReceiptAmount("12345", "KWD"), "12,345 KWD");
  assert.equal(formatReceiptAmount("900719925474099301", "EUR"), "9 007 199 254 740 993,01 EUR");
});

void test("PDF rendering rejects a changed hash and invalid document metadata", async () => {
  const input = {
    publicReference: "fnd_test",
    currencyCode: "XOF",
    countryCode: "ML",
    sourceSnapshot: snapshot,
    sourceSnapshotHash: payoutSnapshotHash(snapshot),
  };
  await assert.rejects(
    renderTontineReceiptPdf({ ...input, sourceSnapshotHash: "a".repeat(64) }),
    /integrity/,
  );
  for (const changed of [
    { publicReference: "injected\nheader" },
    { currencyCode: "€" },
    { countryCode: "MALI" },
  ])
    await assert.rejects(renderTontineReceiptPdf({ ...input, ...changed }));
});

void test("malformed, unbalanced, indivisible and unprintable snapshots cannot become a receipt", () => {
  for (const changed of [
    { grossAmount: "20001" },
    { amountReceived: "14671" },
    { amountReceived: "0" },
    { feeAmount: "-1" },
    { taxAmount: "0.5" },
    { roundNumber: 0 },
    { allocationBps: 10001 },
    { paidAt: "not-a-date" },
    { paidAt: "2026-02-30T12:00:00.000Z" },
    { payoutReference: "x\nInjected" },
    { tontineReference: "💸" },
    { grossAmount: "1".repeat(39) },
  ])
    assert.throws(() => parseTontineReceipt({ ...snapshot, ...changed }));
  for (const value of [null, [], "", 1]) assert.throws(() => parseTontineReceipt(value));
});

void test("receipt controller streams binary bytes privately without JSON conversion", async () => {
  const bytes = Buffer.from("%PDF-1.7\n%%EOF");
  const controller = new TontineController(
    {} as never,
    {
      receiptPdf: (actor: string, reference: string, number: number) => {
        assert.deepEqual([actor, reference, number], ["beneficiary", "tnt_test", 2]);
        return Promise.resolve(bytes);
      },
    } as never,
    {} as never,
    {} as never,
    { receiptForRound: () => Promise.resolve(null) } as never,
  );
  const response = await controller.payoutReceiptPdf("tnt_test", "2", {
    authentication: { userId: "beneficiary" },
  } as never);
  assert.ok(response instanceof StreamableFile);
  assert.equal(serializeBigInts(response), response);
  assert.deepEqual(response.getHeaders(), {
    type: "application/pdf",
    disposition: 'attachment; filename="mansa-recu-tontine.pdf"',
    length: bytes.length,
  });
});
