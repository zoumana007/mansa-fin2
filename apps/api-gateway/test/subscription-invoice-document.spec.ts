import assert from "node:assert/strict";
import test from "node:test";
import { hashSubscriptionInvoiceDocument } from "../src/subscription/subscription-invoice-document.js";

void test("invoice document hash is deterministic and changes with legal content", () => {
  const snapshot = {
    legalNumber: "ML-2026-series-00000001",
    invoiceReference: "inv",
    issuer: {
      type: "MANSA",
      reference: "issuer",
      countryCode: "ML",
      legalName: "Mansa Mali",
      taxIdentifier: "NIF-01",
      address: { city: "Bamako" },
      legalMentions: null,
    },
    subscriberUserId: "user",
    customer: null,
    currencyCode: "XOF",
    periodStart: "2026-01-01T00:00:00.000Z",
    periodEnd: "2026-02-01T00:00:00.000Z",
    subtotalAmount: "100",
    discountAmount: "0",
    taxAmount: "18",
    totalAmount: "118",
    issuedAt: "2026-01-01T00:00:00.000Z",
  };
  assert.equal(
    hashSubscriptionInvoiceDocument(snapshot),
    hashSubscriptionInvoiceDocument(snapshot),
  );
  assert.notEqual(
    hashSubscriptionInvoiceDocument(snapshot),
    hashSubscriptionInvoiceDocument({ ...snapshot, totalAmount: "119" }),
  );
});
