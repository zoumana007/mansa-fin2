import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  parseClientTontineRefunds,
  parseClientTontineRefundReceipt,
  tontineRefundReceiptPdfUrl,
  tontineRefundReceiptPdfFileName,
} from "../src/api/tontine-refund-receipt";
import { getClientTontineRefunds, getClientTontineRefundReceipt } from "../src/api/tontines";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  payerWalletId: "wallet",
};
const refund = {
  publicReference: "tnrs_test",
  refundReference: "tnrf_test",
  contributionReference: "tnc_test",
  status: "PAID",
  amount: "1000",
  currencyCode: "XOF",
  paidAt: "2026-10-12T12:00:00.000Z",
} as const;
const document = {
  publicReference: "fnd_test",
  status: "AVAILABLE",
  currencyCode: "XOF",
  countryCode: "ML",
  sourceSnapshotHash: "a".repeat(64),
  sourceSnapshot: {
    version: 1,
    kind: "TONTINE_REFUND",
    settlementReference: refund.publicReference,
    refundReference: refund.refundReference,
    contributionReference: refund.contributionReference,
    tontineReference: "tnt_test",
    roundNumber: 1,
    amountReceived: "1000",
    refundedFees: "0",
    refundedTaxes: "0",
    walletReference: "wal_test",
    paidAt: refund.paidAt,
  },
};
void test("client accepts only paid, matching personal refund receipt evidence", () => {
  assert.deepEqual(parseClientTontineRefunds([refund]), [refund]);
  assert.deepEqual(parseClientTontineRefundReceipt(document, "tnt_test", refund), document);
  for (const change of [{ status: "RESERVED" }, { amount: "-1" }, { paidAt: "invalid" }])
    assert.throws(() => parseClientTontineRefunds([{ ...refund, ...change }]));
  assert.throws(() => parseClientTontineRefunds([refund, refund]));
  for (const change of [
    { refundedFees: "1" },
    { amountReceived: "999" },
    { tontineReference: "tnt_other" },
    { refundReference: "tnrf_other" },
  ])
    assert.throws(() =>
      parseClientTontineRefundReceipt(
        { ...document, sourceSnapshot: { ...document.sourceSnapshot, ...change } },
        "tnt_test",
        refund,
      ),
    );
});
void test("refund API and PDF use authenticated own-beneficiary routes and safe filenames", async () => {
  const fetcher: typeof fetch = (url, input) => {
    const path = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    assert.equal(input?.method, "GET");
    assert.equal(input.cache, "no-store");
    assert.equal(input.redirect, "error");
    assert.equal(input.credentials, "omit");
    assert.deepEqual(input.headers, { authorization: "Bearer test-token" });
    return Promise.resolve(
      new Response(JSON.stringify(path.endsWith("/refunds/me") ? [refund] : document), {
        status: 200,
      }),
    );
  };
  assert.deepEqual(await getClientTontineRefunds(session, "tnt_test", fetcher), [refund]);
  assert.deepEqual(
    await getClientTontineRefundReceipt(session, "tnt_test", refund, fetcher),
    document,
  );
  assert.equal(
    tontineRefundReceiptPdfUrl(session, "tnt_test", "tnrf_test"),
    "https://api.mansa.test/v1/tontines/tnt_test/refund-instructions/tnrf_test/receipt/pdf",
  );
  assert.equal(
    tontineRefundReceiptPdfFileName("tnrf_test"),
    "mansa-recu-remboursement-tnrf_test.pdf",
  );
  assert.throws(() => tontineRefundReceiptPdfFileName("../../private"));
  const source = await readFile(
    new URL("../src/services/tontine-receipt-pdf.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /downloadAndShareTontineRefundReceiptPdf/);
  assert.match(source, /downloadAndSharePrivatePdf/);
});
