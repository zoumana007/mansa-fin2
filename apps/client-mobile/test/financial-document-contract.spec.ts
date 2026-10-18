import assert from "node:assert/strict";
import test from "node:test";
import {
  parseClientFinancialDocument,
  parseClientFinancialDocuments,
} from "../src/api/financial-document-contract";
import {
  getClientFinancialDocument,
  listClientFinancialDocuments,
  financialDocumentTypeLabel,
  financialDocumentStatusLabel,
} from "../src/api/financial-documents";
import { financialDocumentFixture } from "./support/financial-document-fixture";

const session = {
  apiBaseUrl: "https://api.test",
  accessToken: "test-token",
  payerWalletId: "wallet",
};
const reply =
  (value: unknown, status = 200): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(value), { status }));

void test("document metadata is projected, bounded and forward compatible without raw fields", () => {
  const document = financialDocumentFixture({
    documentType: "FUTURE_TYPE",
    status: "FUTURE_STATUS",
  });
  assert.deepEqual(
    parseClientFinancialDocument({ ...document, sourceSnapshot: { secret: "not for UI" } }),
    document,
  );
  assert.equal(financialDocumentTypeLabel("__proto__"), "__proto__");
  assert.equal(financialDocumentStatusLabel("constructor"), "constructor");
  assert.deepEqual(parseClientFinancialDocuments([]), []);
});

void test("malformed document fields fail closed instead of reaching React renders", () => {
  const document = financialDocumentFixture();
  for (const change of [
    { id: {} },
    { publicReference: "" },
    { status: null },
    { countryCode: "MALI" },
    { currencyCode: "bitcoin" },
    { createdAt: "bad date" },
    { issuedAt: "2026-02-30T00:00:00.000Z" },
    { periodEnd: document.periodStart },
    { versions: null },
    { subscriptionInvoice: {} },
    { publicReference: "a\nsecret" },
    { publicReference: "x".repeat(257) },
    { versions: [{ versionNumber: -1 }] },
  ])
    assert.throws(() => parseClientFinancialDocument({ ...document, ...change }));
  for (const value of [null, [], "invalid", {}])
    assert.throws(() => parseClientFinancialDocument(value));
});

void test("versions require safe identifiers and dates; duplicate list entries and oversized lists are refused", () => {
  const version = {
    versionNumber: 1,
    templateVersion: "pdf-v1",
    locale: "fr-FR",
    contentHash: "a".repeat(64),
    generatedAt: "2026-02-01T00:00:00.000Z",
  };
  assert.deepEqual(
    parseClientFinancialDocument(financialDocumentFixture({ versions: [version] })).versions,
    [version],
  );
  assert.throws(() =>
    parseClientFinancialDocument(financialDocumentFixture({ versions: [version, version] })),
  );
  assert.throws(() =>
    parseClientFinancialDocuments([financialDocumentFixture(), financialDocumentFixture()]),
  );
  assert.throws(() =>
    parseClientFinancialDocuments(Array.from({ length: 101 }, () => financialDocumentFixture())),
  );
  assert.throws(() => parseClientFinancialDocuments({ documents: [] }));
});

void test("detail API refuses a response for another document", async () => {
  await assert.rejects(
    getClientFinancialDocument(session, "other", reply(financialDocumentFixture())),
    /sélection/,
  );
});

void test("HTTP, JSON and network failures are localized and never expose server internals", async () => {
  for (const status of [401, 403, 404, 500])
    await assert.rejects(
      listClientFinancialDocuments(session, reply({ message: "secret SQL stack" }, status)),
      (error: Error) => {
        assert.ok(!error.message.includes("secret"));
        return true;
      },
    );
  await assert.rejects(
    listClientFinancialDocuments(session, () =>
      Promise.resolve(new Response("<html>proxy</html>")),
    ),
    /réponse documentaire/i,
  );
  await assert.rejects(
    listClientFinancialDocuments(session, () => Promise.reject(new Error("secret native stack"))),
    /Connexion interrompue/,
  );
});

void test("unsafe destinations fail before token transmission and fetch forbids redirects", async () => {
  let calls = 0;
  const fetcher: typeof fetch = (_url, init) => {
    calls++;
    assert.equal(init?.redirect, "error");
    return Promise.resolve(new Response("[]"));
  };
  for (const apiBaseUrl of [
    "http://remote.test",
    "file:///private",
    "https://user:pass@api.test",
    "https://api.test?token=secret",
  ]) {
    await assert.rejects(listClientFinancialDocuments({ ...session, apiBaseUrl }, fetcher));
  }
  assert.equal(calls, 0);
  await listClientFinancialDocuments(session, fetcher);
  assert.equal(calls, 1);
});
