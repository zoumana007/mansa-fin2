import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { NotFoundException } from "@nestjs/common";
import { PDFDocument } from "pdf-lib";
import { SubscriptionInvoicePdfService } from "../src/subscription/subscription-invoice-pdf.service.js";
import { hashSubscriptionInvoiceDocument } from "../src/subscription/subscription-invoice-document.js";

void test("PDF lookup requires the authenticated subscriber and hides unknown invoices", async () => {
  const service = new SubscriptionInvoicePdfService({
    subscriptionInvoice: {
      findFirst: (input: { where: unknown }) => {
        assert.deepEqual(input.where, {
          publicReference: "other-invoice",
          subscription: { subscriberUserId: "current-user" },
        });
        return Promise.resolve(null);
      },
    },
  } as never);
  await assert.rejects(
    service.renderForSubscriber("current-user", "other-invoice"),
    NotFoundException,
  );
});

void test("subscription invoice PDF is rendered only from an intact snapshot", async () => {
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
      legalMentions: "Facture émise par Mansa.",
    },
    subscriberUserId: "user",
    customer: { legalName: "Client Mansa", taxIdentifier: null, address: { city: "Bamako" } },
    lines: [
      {
        description: "Mansa+ Premium",
        quantity: "1",
        unitAmount: "100",
        discountAmount: "0",
        taxAmount: "18",
        totalAmount: "118",
      },
    ],
    currencyCode: "XOF",
    periodStart: "2026-01-01T00:00:00.000Z",
    periodEnd: "2026-02-01T00:00:00.000Z",
    subtotalAmount: "100",
    discountAmount: "0",
    taxAmount: "18",
    totalAmount: "118",
    issuedAt: "2026-01-01T00:00:00.000Z",
  };
  const service = new SubscriptionInvoicePdfService({
    subscriptionInvoice: {
      findFirst: () =>
        Promise.resolve({
          legalNumber: snapshot.legalNumber,
          financialDocument: {
            sourceSnapshot: snapshot,
            sourceSnapshotHash: hashSubscriptionInvoiceDocument(snapshot),
          },
        }),
    },
  } as never);
  const pdf = await service.renderForSubscriber("user", "inv");
  assert.deepEqual(pdf.subarray(0, 4), Buffer.from("%PDF"));
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), 1);

  const firstLine = snapshot.lines[0];
  assert.ok(firstLine);
  snapshot.lines = Array.from({ length: 24 }, (_, index) => ({
    ...firstLine,
    description: `Ligne ${String(index + 1)} - Abonnement mensuel avec options et assistance incluse`,
  }));
  snapshot.subtotalAmount = "2400";
  snapshot.taxAmount = "432";
  snapshot.totalAmount = "2832";
  const paginated = await service.renderForSubscriber("user", "inv");
  assert.equal((await PDFDocument.load(paginated)).getPageCount(), 2);
  const reviewPath = process.env.MANSA_INVOICE_TEST_REVIEW_PATH;
  if (reviewPath) writeFileSync(reviewPath, paginated, { flag: "wx" });
});

void test("legacy invoice snapshots remain downloadable and tampering is rejected", async () => {
  const snapshot = {
    legalNumber: "ML-legacy-1",
    invoiceReference: "legacy",
    issuer: { type: "MANSA", reference: "issuer", countryCode: "ML" },
    subscriberUserId: "user",
    currencyCode: "XOF",
    periodStart: "2026-01-01T00:00:00.000Z",
    periodEnd: "2026-02-01T00:00:00.000Z",
    subtotalAmount: "100",
    discountAmount: "0",
    taxAmount: "0",
    totalAmount: "100",
    issuedAt: "2026-01-01T00:00:00.000Z",
  };
  const sourceSnapshotHash = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
  const service = new SubscriptionInvoicePdfService({
    subscriptionInvoice: {
      findFirst: () =>
        Promise.resolve({
          legalNumber: snapshot.legalNumber,
          financialDocument: { sourceSnapshot: snapshot, sourceSnapshotHash },
        }),
    },
  } as never);
  assert.deepEqual(
    (await service.renderForSubscriber("user", "legacy")).subarray(0, 4),
    Buffer.from("%PDF"),
  );
  assert.equal(
    createHash("sha256").update(JSON.stringify(snapshot)).digest("hex"),
    sourceSnapshotHash,
  );
  snapshot.totalAmount = "999";
  await assert.rejects(service.renderForSubscriber("user", "legacy"), /integrity check failed/);
});
