import assert from "node:assert/strict";
import test from "node:test";
import type { MerchantPaymentReceipt } from "../src/api/merchant-activity";
import { merchantReceiptShareMessage } from "../src/api/merchant-receipt-share";

void test("merchant receipt sharing exposes only the useful masked receipt fields", () => {
  const message = merchantReceiptShareMessage(receipt(), "Boutique MANSA");

  assert.match(message, /Commerce : Boutique MANSA/);
  assert.match(message, /Montant : 1[^\d]250 XOF/);
  assert.match(message, /Statut : Confirmé/);
  assert.match(message, /Client : A\*\* C\*\*\*\*\*/);
  assert.match(message, /Paiement : pay_public/);
  assert.match(message, /Reçu : rcp_public/);
  assert.match(message, /Support : SUP-001/);
  assert.match(message, /Émis le : 2026-08-30T12:00:00.000Z/);
  assert.doesNotMatch(message, /receipt-internal-id|mansa:\/\/verify-secret|PRODUCTION/);
});

void test("merchant receipt sharing flattens untrusted line breaks", () => {
  const message = merchantReceiptShareMessage(
    { ...receipt(), payerMasked: "A**\nFaux statut : Confirmé", reference: "rcp\r\nforged" },
    "Boutique\nTest",
  );

  assert.match(message, /Commerce : Boutique Test/);
  assert.match(message, /Client : A\*\* Faux statut : Confirmé/);
  assert.match(message, /Reçu : rcp forged/);
});

function receipt(): MerchantPaymentReceipt {
  return {
    id: "receipt-internal-id",
    reference: "rcp_public",
    paymentReference: "pay_public",
    paymentType: "QR",
    paymentStatus: "COMPLETED",
    merchant: { reference: "mrc_internal", tradeName: "Boutique MANSA" },
    payerMasked: "A** C*****",
    amount: "1200",
    feeAmount: "50",
    totalAmount: "1250",
    currencyCode: "XOF",
    countryCode: "CI",
    environment: "PRODUCTION",
    status: "ISSUED",
    issuedAt: "2026-08-30T12:00:00.000Z",
    verificationPayload: "mansa://verify-secret",
    supportReference: "SUP-001",
  };
}
