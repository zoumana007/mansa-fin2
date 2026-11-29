import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createDocumentRequestGate } from "../src/utils/document-request-gate";
import {
  appendClientFinancialDocumentPage,
  listClientFinancialDocumentPage,
} from "../src/api/financial-documents";
import { financialDocumentFixture } from "./support/financial-document-fixture";
const session = { apiBaseUrl: "https://api.test", accessToken: "private", payerWalletId: "wallet" };
const id = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const documents = (count: number, offset = 0) =>
  Array.from({ length: count }, (_, n) =>
    financialDocumentFixture({ id: id(n + offset), publicReference: `fnd_${String(n + offset)}` }),
  );
const reply =
  (value: unknown): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(value)));

void test("page API sends authenticated bounded requests and appends beyond 100 documents", async () => {
  const first = documents(50);
  const page = await listClientFinancialDocumentPage(session, null, (url, init) => {
    assert.equal(url, "https://api.test/v1/financial-documents/me/page");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer private");
    assert.equal(init?.redirect, "error");
    assert.equal(init.cache, "no-store");
    return reply({ documents: first, nextCursor: id(49) })(url, init);
  });
  const second = await listClientFinancialDocumentPage(
    session,
    page.nextCursor,
    reply({ documents: documents(50, 50), nextCursor: id(99) }),
  );
  const last = await listClientFinancialDocumentPage(
    session,
    second.nextCursor,
    reply({ documents: documents(37, 100), nextCursor: null }),
  );
  const all = appendClientFinancialDocumentPage(
    appendClientFinancialDocumentPage(page.documents, second),
    last,
  );
  assert.equal(all.length, 137);
  assert.equal(new Set(all.map((d) => d.id)).size, 137);
});

void test("malformed and looping pages fail closed without changing the current list", async () => {
  for (const page of [
    null,
    [],
    {},
    { documents: documents(51), nextCursor: null },
    { documents: [], nextCursor: id(1) },
    { documents: documents(50), nextCursor: "../secret" },
    { documents: documents(50), nextCursor: id(2) },
  ])
    await assert.rejects(listClientFinancialDocumentPage(session, null, reply(page)));
  await assert.rejects(
    listClientFinancialDocumentPage(
      session,
      id(0),
      reply({ documents: documents(1), nextCursor: null }),
    ),
  );
  let calls = 0;
  await assert.rejects(
    listClientFinancialDocumentPage(session, "../secret", () => {
      calls++;
      return Promise.reject(Error("must not fetch"));
    }),
  );
  assert.equal(calls, 0);
  const previous = documents(50);
  const original = structuredClone(previous);
  assert.throws(() =>
    appendClientFinancialDocumentPage(previous, { documents: documents(1), nextCursor: null }),
  );
  assert.deepEqual(previous, original);
  await assert.rejects(
    listClientFinancialDocumentPage(session, id(49), () => Promise.reject(Error("private stack"))),
    /Connexion interrompue/,
  );
  assert.equal(
    appendClientFinancialDocumentPage(previous, { documents: documents(1, 50), nextCursor: null })
      .length,
    51,
  );
});

void test("refresh invalidates an older page while the screen preserves retry and duplicate-tap guards", () => {
  const gate = createDocumentRequestGate();
  const page = gate.begin("list");
  const refresh = gate.begin("list");
  assert.equal(page(), false);
  assert.equal(refresh(), true);
  gate.invalidate();
  assert.equal(refresh(), false);
  const source = readFileSync(
    new URL("../src/screens/FinancialDocumentsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(source.includes("listLock.current"));
  assert.ok(source.includes("listLock.current === lock"));
  assert.ok(source.includes("opened && current() && result.artifactArchived"));
  assert.ok(source.includes("appendClientFinancialDocumentPage(documents, page)"));
  assert.ok(source.includes("setNextCursor(page.nextCursor)"));
  assert.ok(source.includes("Charger plus"));
  assert.ok(!source.includes("setDocuments(null)"));
});
