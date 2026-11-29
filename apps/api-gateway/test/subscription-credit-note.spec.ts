import assert from "node:assert/strict";
import test from "node:test";

import { ConflictException, NotFoundException } from "@nestjs/common";
import { SubscriptionCreditNoteService } from "../src/subscription/subscription-credit-note.service.js";

function serviceWith(
  invoice: { id: string; currencyCode: string; totalAmount: bigint } | null,
  reserved = 0n,
) {
  let queryLocked = false;
  let created: Record<string, unknown> | null = null;
  const service = new SubscriptionCreditNoteService({
    $transaction: (run: (database: unknown) => unknown) =>
      run({
        $queryRaw: () => {
          queryLocked = true;
          return Promise.resolve([]);
        },
        subscriptionInvoice: {
          findFirst: () => {
            assert.equal(queryLocked, true);
            return Promise.resolve(invoice);
          },
        },
        subscriptionCreditNote: {
          aggregate: () => Promise.resolve({ _sum: { totalAmount: reserved } }),
          create: ({ data }: { data: Record<string, unknown> }) => {
            created = data;
            return Promise.resolve(data);
          },
        },
      }),
  } as never);
  return { service, created: () => created };
}

const base = {
  invoicePublicReference: "inv_1",
  reason: "Double prélèvement",
  correctedLines: [{ description: "Abonnement" }],
  subtotalAmount: "100",
  taxAmount: "18",
  totalAmount: "118",
  resolution: "NEXT_INVOICE_CREDIT" as const,
};

void test("credit note draft locks the invoice and reserves a bounded amount", async () => {
  const setup = serviceWith({ id: "invoice", currencyCode: "XOF", totalAmount: 500n }, 200n);
  await setup.service.createDraft("operator", base);
  const created = setup.created();
  assert.ok(created);
  assert.equal(created.invoiceId, "invoice");
  assert.equal(created.currencyCode, "XOF");
  assert.equal(created.createdByUserId, "operator");
  assert.equal(created.status, undefined);
});

void test("credit note refuses amounts beyond the remaining invoice amount", async () => {
  const setup = serviceWith({ id: "invoice", currencyCode: "XOF", totalAmount: 300n }, 200n);
  await assert.rejects(setup.service.createDraft("operator", base), ConflictException);
  assert.equal(setup.created(), null);
});

void test("credit note requires an issued source invoice and a consistent correction", async () => {
  const absent = serviceWith(null);
  await assert.rejects(absent.service.createDraft("operator", base), NotFoundException);
  const setup = serviceWith({ id: "invoice", currencyCode: "XOF", totalAmount: 500n });
  await assert.rejects(
    setup.service.createDraft("operator", { ...base, totalAmount: "119" }),
    ConflictException,
  );
  await assert.rejects(
    setup.service.createDraft("operator", { ...base, resolution: "REFUND_PENDING" }),
    ConflictException,
  );
});
