import assert from "node:assert/strict";
import test from "node:test";
import { merchantReceiptsCsv } from "../src/api/merchant-activity-export";
import type { MerchantPaymentReceipt } from "../src/api/merchant-activity";

void test("merchant CSV export contains only the selected masked receipt view", () => {
  const csv = merchantReceiptsCsv([receipt("A** C*****", "1000")]);
  assert.match(csv, /"Client masqué"/);
  assert.match(csv, /"A\*\* C\*\*\*\*\*"/);
  assert.match(csv, /"1000";"0";"1000";"XOF"/);
  assert.doesNotMatch(csv, /verificationPayload|countryCode|environment/i);
});

void test("merchant CSV export neutralizes spreadsheet formulas and escapes quotes", () => {
  const csv = merchantReceiptsCsv([receipt('=HYPERLINK("bad")', "+1000")]);
  assert.match(csv, /"'=HYPERLINK\(""bad""\)"/);
  assert.match(csv, /"'\+1000"/);
});

function receipt(payerMasked: string, amount: string): MerchantPaymentReceipt {
  return {
    id: "receipt-id",
    reference: "rcp_reference",
    paymentReference: "pay_reference",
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
    issuedAt: "2026-08-30T12:00:00.000Z",
    verificationPayload: "mansa://payment-receipts/verify/secret",
    supportReference: "rcp_reference",
  };
}
