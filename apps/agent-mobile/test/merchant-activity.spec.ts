import assert from "node:assert/strict";
import test from "node:test";
import {
  getMerchantPaymentReceipt,
  getMerchantQrSummary,
  listMerchantPaymentReceipts,
} from "../src/api/merchant-activity";

const session = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test",
  merchant: {
    id: "merchant-id",
    publicReference: "mrc_boutique",
    tradeName: "Boutique A",
    status: "ACTIVE",
    kybStatus: "APPROVED",
    currencyCode: "XOF",
  },
};

void test("MANSA Pro keeps only receipts owned by the active merchant space", async () => {
  let authorization: string | null = null;
  let requestedUrl = "";
  const fetcher: typeof fetch = (input, init) => {
    requestedUrl =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    authorization = new Headers(init?.headers).get("authorization");
    return Promise.resolve(
      Response.json({
        items: [receipt("receipt-one", "mrc_boutique")],
        nextCursor: "018f4d6a-1234-7000-8000-123456789abc",
      }),
    );
  };
  const page = await listMerchantPaymentReceipts(
    session,
    "P7D",
    "018f4d6a-0000-7000-8000-123456789abc",
    fetcher,
  );
  assert.equal(authorization, "Bearer access-token");
  assert.equal(
    requestedUrl,
    "https://api.mansa.test/v1/merchants/me/receipts?period=P7D&cursor=018f4d6a-0000-7000-8000-123456789abc",
  );
  assert.deepEqual(
    page.items.map(({ id }) => id),
    ["receipt-one"],
  );
  assert.equal(page.nextCursor, "018f4d6a-1234-7000-8000-123456789abc");
});

void test("MANSA Pro loads the server-calculated confirmed QR summary", async () => {
  let requestedUrl = "";
  const fetcher: typeof fetch = (input) => {
    requestedUrl =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return Promise.resolve(
      Response.json({
        scope: "QR_CONFIRMED_RECEIPTS",
        period: "P7D",
        windowStartedAt: "2026-08-23T12:00:00.000Z",
        confirmedReceiptCount: 2,
        confirmedAmount: "2500",
        currencyCode: "XOF",
        latestConfirmedAt: "2026-08-29T12:00:00.000Z",
      }),
    );
  };
  const summary = await getMerchantQrSummary(session, "P7D", fetcher);
  assert.equal(requestedUrl, "https://api.mansa.test/v1/merchants/me/qr-summary?period=P7D");
  assert.equal(summary.confirmedAmount, "2500");
  assert.equal(summary.confirmedReceiptCount, 2);
});

void test("MANSA Pro loads an owned receipt detail through the authenticated endpoint", async () => {
  let requestedUrl = "";
  let authorization: string | null = null;
  const fetcher: typeof fetch = (input, init) => {
    requestedUrl =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    authorization = new Headers(init?.headers).get("authorization");
    return Promise.resolve(Response.json(receipt("receipt-one", "mrc_boutique")));
  };
  const result = await getMerchantPaymentReceipt(session, "receipt-one", fetcher);
  assert.equal(requestedUrl, "https://api.mansa.test/v1/payments/me/receipts/receipt-one");
  assert.equal(authorization, "Bearer access-token");
  assert.equal(result.reference, "rcp_receipt-one");
});

function receipt(id: string, merchantReference: string) {
  return {
    id,
    reference: `rcp_${id}`,
    paymentReference: `pay_${id}`,
    paymentType: "QR",
    paymentStatus: "COMPLETED",
    merchant: { reference: merchantReference, tradeName: "Boutique" },
    payerMasked: "A** C*****",
    amount: "1000",
    feeAmount: "0",
    totalAmount: "1000",
    currencyCode: "XOF",
    countryCode: "GN",
    environment: "SANDBOX",
    status: "ISSUED",
    issuedAt: "2026-08-29T12:00:00.000Z",
    verificationPayload: "mansa://payment-receipts/verify/test",
    supportReference: `rcp_${id}`,
  };
}
