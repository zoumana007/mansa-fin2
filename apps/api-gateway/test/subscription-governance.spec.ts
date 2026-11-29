import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { ConflictException } from "@nestjs/common";
import { SubscriptionGovernanceService } from "../src/subscription/subscription-governance.service.js";
import type { SubscriptionInvoiceDocumentSnapshot } from "../src/subscription/subscription-invoice-document.js";

const migration = new URL(
  "../../../database/prisma/migrations/20261106000000_add_subscription_plan_countries/migration.sql",
  import.meta.url,
);

void test("subscription plan country availability is explicit and additive", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /CREATE TABLE "subscription_plan_countries"/);
  assert.match(sql, /"enabled" BOOLEAN NOT NULL DEFAULT false/);
  assert.doesNotMatch(sql, /DELETE FROM|TRUNCATE|DROP TABLE/i);
});

void test("a draft plan cannot be published in a country", async () => {
  const service = new SubscriptionGovernanceService({
    subscriptionPlan: { findUnique: () => Promise.resolve({ id: "plan-id", status: "DRAFT" }) },
  } as never);
  await assert.rejects(
    service.setCountryAvailability("spl_test", "ML", true),
    (error: unknown) => error instanceof ConflictException,
  );
});

void test("only a draft subscription invoice can be issued", async () => {
  const service = new SubscriptionGovernanceService({
    $transaction: (run: (database: unknown) => unknown) =>
      run({
        $queryRaw: () => Promise.resolve([]),
        subscriptionInvoice: { findFirst: () => Promise.resolve(null) },
      }),
  } as never);
  await assert.rejects(
    service.issueInvoice("inv_final"),
    (error: unknown) => error instanceof ConflictException,
  );
});

void test("issuance allocates a scoped number and shares its date with the document", async () => {
  interface InvoiceWrite {
    legalNumber: string;
    financialDocumentId: string;
    issuedAt: Date;
  }
  interface DocumentWrite {
    issuedAt: Date;
    sourceSnapshot: SubscriptionInvoiceDocumentSnapshot;
  }
  interface SequenceWrite {
    create: { issuerReference: string };
    update: unknown;
  }
  const writes: { invoice?: InvoiceWrite; document?: DocumentWrite; sequence?: SequenceWrite } = {};
  let locked = false;
  const service = new SubscriptionGovernanceService({
    $transaction: (run: (database: unknown) => unknown) =>
      run({
        $queryRaw: () => {
          locked = true;
          return Promise.resolve([]);
        },
        subscriptionInvoice: {
          findFirst: () => {
            assert.equal(locked, true);
            return Promise.resolve({
              id: "invoice",
              publicReference: "inv",
              legalNumber: null,
              financialDocumentId: null,
              currencyCode: "XOF",
              subtotalAmount: 100n,
              discountAmount: 0n,
              taxAmount: 0n,
              totalAmount: 100n,
              periodStart: new Date(0),
              periodEnd: new Date(1),
              subscription: {
                subscriberUserId: "user",
                countryCode: "ML",
                planVersion: {
                  plan: { ownerType: "MANSA", ownerReference: "issuer", name: "Mansa+ Premium" },
                },
              },
            });
          },
          update: ({ data }: { data: InvoiceWrite }) => {
            writes.invoice = data;
            return Promise.resolve(data);
          },
        },
        subscriptionInvoiceNumberSequence: {
          upsert: (input: SequenceWrite) => {
            writes.sequence = input;
            return Promise.resolve({ id: "series", nextValue: 43 });
          },
        },
        subscriptionLegalEntity: {
          findFirst: () =>
            Promise.resolve({
              legalName: "Mansa test",
              taxIdentifier: "TEST-1",
              address: { city: "Bamako" },
              legalMentions: null,
            }),
        },
        subscriptionBillingProfile: {
          findFirst: () =>
            Promise.resolve({
              legalName: "Client test",
              taxIdentifier: null,
              address: { city: "Bamako" },
            }),
        },
        financialDocument: {
          create: ({ data }: { data: DocumentWrite }) => {
            writes.document = data;
            return Promise.resolve({ id: "document" });
          },
        },
      }),
  } as never);
  await service.issueInvoice("inv_test");
  const { invoice: invoiceData, document: documentData, sequence: sequenceInput } = writes;
  assert.ok(invoiceData && documentData && sequenceInput);
  assert.equal(sequenceInput.create.issuerReference, "issuer");
  assert.deepEqual(sequenceInput.update, { nextValue: { increment: 1 } });
  assert.match(invoiceData.legalNumber, /^ML-\d{4}-series-00000042$/);
  assert.equal(invoiceData.financialDocumentId, "document");
  assert.equal(invoiceData.issuedAt, documentData.issuedAt);
  assert.equal(documentData.sourceSnapshot.legalNumber, invoiceData.legalNumber);
  assert.equal(documentData.sourceSnapshot.issuer.legalName, "Mansa test");
  assert.equal(documentData.sourceSnapshot.customer?.legalName, "Client test");
  assert.deepEqual(documentData.sourceSnapshot.lines, [
    {
      description: "Mansa+ Premium",
      quantity: "1",
      unitAmount: "100",
      discountAmount: "0",
      taxAmount: "0",
      totalAmount: "100",
    },
  ]);
});

void test("missing active issuer refuses issuance before allocating a number", async () => {
  let allocated = false;
  const service = new SubscriptionGovernanceService({
    $transaction: (run: (database: unknown) => unknown) =>
      run({
        $queryRaw: () => Promise.resolve([]),
        subscriptionInvoice: {
          findFirst: () =>
            Promise.resolve({
              legalNumber: null,
              financialDocumentId: null,
              subscription: {
                subscriberUserId: "user",
                countryCode: "ML",
                planVersion: { plan: { ownerType: "MANSA", ownerReference: "issuer" } },
              },
            }),
        },
        subscriptionLegalEntity: {
          findFirst: (input: unknown) => {
            assert.deepEqual(input, {
              where: {
                ownerType: "MANSA",
                ownerReference: "issuer",
                countryCode: "ML",
                active: true,
              },
            });
            return Promise.resolve(null);
          },
        },
        subscriptionInvoiceNumberSequence: {
          upsert: () => {
            allocated = true;
            throw new Error("Must not allocate");
          },
        },
      }),
  } as never);
  await assert.rejects(service.issueInvoice("inv"), /active legal invoice issuer is required/);
  assert.equal(allocated, false);
});
