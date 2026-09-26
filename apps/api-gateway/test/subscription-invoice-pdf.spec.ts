import assert from "node:assert/strict";
import test from "node:test";
import { SubscriptionInvoicePdfService } from "../src/subscription/subscription-invoice-pdf.service.js";
import { hashSubscriptionInvoiceDocument } from "../src/subscription/subscription-invoice-document.js";

void test("subscription invoice PDF is rendered only from an intact snapshot", async () => {
  const snapshot = { legalNumber: "ML-2026-series-00000001", invoiceReference: "inv", issuer: { type: "MANSA", reference: "issuer", countryCode: "ML", legalName: "Mansa Mali", taxIdentifier: "NIF-01", address: { city: "Bamako" }, legalMentions: "Facture émise par Mansa." }, subscriberUserId: "user", customer: { legalName: "Client Mansa", taxIdentifier: null, address: { city: "Bamako" } }, currencyCode: "XOF", periodStart: "2026-01-01T00:00:00.000Z", periodEnd: "2026-02-01T00:00:00.000Z", subtotalAmount: "100", discountAmount: "0", taxAmount: "18", totalAmount: "118", issuedAt: "2026-01-01T00:00:00.000Z" };
  const service = new SubscriptionInvoicePdfService({ subscriptionInvoice: { findFirst: () => Promise.resolve({ legalNumber: snapshot.legalNumber, financialDocument: { sourceSnapshot: snapshot, sourceSnapshotHash: hashSubscriptionInvoiceDocument(snapshot) } }) } } as never);
  const pdf = await service.renderForSubscriber("user", "inv");
  assert.deepEqual(pdf.subarray(0, 4), Buffer.from("%PDF"));
});
