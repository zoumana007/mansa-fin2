import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { ConflictException } from "@nestjs/common";
import { SubscriptionGovernanceService } from "../src/subscription/subscription-governance.service.js";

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
  const service = new SubscriptionGovernanceService(
    {
      subscriptionPlan: { findUnique: () => Promise.resolve({ id: "plan-id", status: "DRAFT" }) },
    } as never,
  );
  await assert.rejects(
    service.setCountryAvailability("spl_test", "ML", true),
    (error: unknown) => error instanceof ConflictException,
  );
});

void test("only a draft subscription invoice can be issued", async () => {
  const service = new SubscriptionGovernanceService(
    {
      $transaction: (run: (database: unknown) => unknown) => run({
        $queryRaw: () => Promise.resolve([]),
        subscriptionInvoice: { findFirst: () => Promise.resolve(null) },
      }),
    } as never,
  );
  await assert.rejects(
    service.issueInvoice("inv_final"),
    (error: unknown) => error instanceof ConflictException,
  );
});

void test("issuance allocates a scoped number and shares its date with the document", async () => {
  let invoiceData: any;
  let documentData: any;
  let sequenceInput: any;
  let locked = false;
  const service = new SubscriptionGovernanceService({
    $transaction: (run: (database: unknown) => unknown) => run({
      $queryRaw: () => { locked = true; return Promise.resolve([]); },
      subscriptionInvoice: {
        findFirst: () => {
          assert.equal(locked, true);
          return Promise.resolve({ id: "invoice", publicReference: "inv", legalNumber: null, financialDocumentId: null,
            currencyCode: "XOF", subtotalAmount: 100n, discountAmount: 0n, taxAmount: 0n, totalAmount: 100n, periodStart: new Date(0), periodEnd: new Date(1),
            subscription: { subscriberUserId: "user", countryCode: "ML",
              planVersion: { plan: { ownerType: "MANSA", ownerReference: "issuer" } } } });
        },
        update: ({ data }: any) => { invoiceData = data; return Promise.resolve(data); },
      },
      subscriptionInvoiceNumberSequence: { upsert: (input: any) => {
        sequenceInput = input;
        return Promise.resolve({ id: "series", nextValue: 43 });
      } },
      financialDocument: { create: ({ data }: any) => {
        documentData = data;
        return Promise.resolve({ id: "document" });
      } },
    }),
  } as never);
  await service.issueInvoice("inv_test");
  assert.equal(sequenceInput.create.issuerReference, "issuer");
  assert.deepEqual(sequenceInput.update, { nextValue: { increment: 1 } });
  assert.match(invoiceData.legalNumber, /^ML-\d{4}-series-00000042$/);
  assert.equal(invoiceData.financialDocumentId, "document");
  assert.equal(invoiceData.issuedAt, documentData.issuedAt);
  assert.equal(documentData.sourceSnapshot.legalNumber, invoiceData.legalNumber);
});
