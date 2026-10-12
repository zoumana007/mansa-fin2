import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  parseTontineRefundReceipt,
  renderTontineRefundReceiptPdf,
} from "../src/tontine/tontine-refund-receipt-pdf.js";
import { payoutSnapshotHash } from "../src/tontine/tontine-payout-policy.js";
import { TontineRefundReceiptController } from "../src/tontine/tontine-refund-receipt.controller.js";
import { AUTHENTICATED_ONLY_KEY } from "../src/security/access.decorators.js";

const snapshot = {
  version: 1,
  kind: "TONTINE_REFUND",
  settlementReference: `tnrs_${"a".repeat(32)}`,
  refundReference: `tnrf_${"b".repeat(32)}`,
  contributionReference: `tnc_${"c".repeat(32)}`,
  tontineReference: `tnt_${"d".repeat(32)}`,
  roundNumber: 12,
  amountReceived: "999999999999999999",
  refundedFees: "0",
  refundedTaxes: "0",
  walletReference: `wal_${"e".repeat(32)}`,
  paidAt: "2026-10-12T12:00:00.000Z",
};
void test("refund receipt PDF is a single-page private principal-only financial proof", async () => {
  const input = {
    publicReference: `fnd_${"f".repeat(32)}`,
    currencyCode: "XOF",
    countryCode: "ML",
    sourceSnapshot: snapshot,
    sourceSnapshotHash: payoutSnapshotHash(snapshot),
  };
  const bytes = await renderTontineRefundReceiptPdf(input);
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(pdf.getTitle(), "Reçu de remboursement Tontine Mansa");
  if (process.env.REFUND_RECEIPT_QA_OUTPUT_PATH)
    await writeFile(process.env.REFUND_RECEIPT_QA_OUTPUT_PATH, bytes);
  await assert.rejects(renderTontineRefundReceiptPdf({ ...input, sourceSnapshotHash: "forged" }));
  for (const change of [
    { refundedFees: "1" },
    { refundedTaxes: "1" },
    { amountReceived: "0" },
    { paidAt: "invalid" },
    { roundNumber: 0 },
    { walletReference: "../../private" },
  ])
    assert.throws(() => parseTontineRefundReceipt({ ...snapshot, ...change }));
  const authenticated: unknown = Reflect.getMetadata(
    AUTHENTICATED_ONLY_KEY,
    TontineRefundReceiptController,
  );
  assert.equal(authenticated, true);
});
