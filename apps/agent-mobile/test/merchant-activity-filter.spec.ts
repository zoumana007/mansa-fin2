import assert from "node:assert/strict";
import test from "node:test";
import { filterMerchantReceipts, sortMerchantReceipts } from "../src/api/merchant-activity-filter";
import type { MerchantPaymentReceipt } from "../src/api/merchant-activity";

const now = new Date("2026-08-30T12:00:00.000Z");
const receipts = [
  receipt("recent", "2026-08-29T12:00:00.000Z", "A** C*****", "1000"),
  receipt("month", "2026-08-10T12:00:00.000Z", "B** D****", "2500"),
  receipt("old", "2026-06-01T12:00:00.000Z", "C** E****", "5000"),
];

void test("merchant activity filters receipts by rolling period", () => {
  assert.deepEqual(
    filterMerchantReceipts(receipts, "", "P7D", now).map(({ id }) => id),
    ["recent"],
  );
  assert.deepEqual(
    filterMerchantReceipts(receipts, "", "P30D", now).map(({ id }) => id),
    ["recent", "month"],
  );
  assert.equal(filterMerchantReceipts(receipts, "", "ALL", now).length, 3);
});

void test("merchant activity search is trimmed and case-insensitive", () => {
  assert.deepEqual(
    filterMerchantReceipts(receipts, "  PAY_MONTH ", "ALL", now).map(({ id }) => id),
    ["month"],
  );
  assert.deepEqual(
    filterMerchantReceipts(receipts, "c*****", "ALL", now).map(({ id }) => id),
    ["recent"],
  );
  assert.deepEqual(
    filterMerchantReceipts(receipts, "5000", "ALL", now).map(({ id }) => id),
    ["old"],
  );
});

void test("merchant activity sorting never mutates the authoritative receipt list", () => {
  assert.deepEqual(
    sortMerchantReceipts(receipts, "OLDEST").map(({ id }) => id),
    ["old", "month", "recent"],
  );
  assert.deepEqual(
    sortMerchantReceipts(receipts, "AMOUNT_DESC").map(({ id }) => id),
    ["old", "month", "recent"],
  );
  assert.deepEqual(
    sortMerchantReceipts(receipts, "AMOUNT_ASC").map(({ id }) => id),
    ["recent", "month", "old"],
  );
  assert.deepEqual(
    receipts.map(({ id }) => id),
    ["recent", "month", "old"],
  );
});

function receipt(
  id: string,
  issuedAt: string,
  payerMasked: string,
  amount: string,
): MerchantPaymentReceipt {
  return {
    id,
    reference: `rcp_${id}`,
    paymentReference: `pay_${id}`,
    paymentType: "QR",
    paymentStatus: "COMPLETED",
    merchant: { reference: "mrc_boutique", tradeName: "Boutique" },
    payerMasked,
    amount,
    feeAmount: "0",
    totalAmount: amount,
    currencyCode: "XOF",
    countryCode: "GN",
    environment: "SANDBOX",
    status: "ISSUED",
    issuedAt,
    verificationPayload: "mansa://payment-receipts/verify/test",
    supportReference: `rcp_${id}`,
  };
}
