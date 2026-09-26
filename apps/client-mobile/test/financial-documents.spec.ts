import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  financialDocumentStatusLabel,
  financialDocumentTypeLabel,
  getClientFinancialDocument,
  listClientFinancialDocuments,
} from "../src/api/financial-documents";
import {
  subscriptionInvoicePdfFileName,
  subscriptionInvoicePdfUrl,
} from "../src/api/subscription-invoice-pdf";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-id",
};

void test("financial documents use only authenticated self-service routes", async () => {
  const calls: string[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    calls.push(url);
    return Promise.resolve(new Response("[]", { status: 200, headers: { "content-type": "application/json" } }));
  }) as typeof fetch;
  await listClientFinancialDocuments(session, fetcher);
  await getClientFinancialDocument(session, "document/id", fetcher);
  assert.deepEqual(calls, [
    "https://api.mansa.test/v1/financial-documents/me",
    "https://api.mansa.test/v1/financial-documents/me/document%2Fid",
  ]);
});

void test("financial document labels stay forward compatible", () => {
  assert.equal(financialDocumentTypeLabel("SUBSCRIPTION_INVOICE"), "Facture d’abonnement");
  assert.equal(financialDocumentTypeLabel("ACCOUNT_STATEMENT"), "Relevé de compte");
  assert.equal(financialDocumentStatusLabel("AVAILABLE"), "Disponible");
  assert.equal(financialDocumentTypeLabel("FUTURE_TYPE"), "FUTURE_TYPE");
});

void test("subscription invoice PDF keeps credentials out of the URL", () => {
  assert.equal(
    subscriptionInvoicePdfUrl(session, "invoice / #1"),
    "https://api.mansa.test/v1/subscriptions/invoices/invoice%20%2F%20%231/pdf",
  );
  assert.equal(subscriptionInvoicePdfFileName("invoice / #1"), "mansa-facture-invoice-1.pdf");
});
