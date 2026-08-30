import assert from "node:assert/strict";
import test from "node:test";
import type { AgentSession } from "../src/api/agent-session";
import {
  createMerchantCatalogItem,
  createMerchantCatalogOption,
  createMerchantCatalogVariant,
  createMerchantCatalogCategory,
  listMerchantCatalog,
  listMerchantCatalogCategories,
  updateMerchantCatalogItem,
  updateMerchantCatalogOption,
  updateMerchantCatalogVariant,
} from "../src/api/merchant-catalog";

const session = { apiBaseUrl: "https://api.mansa.test", accessToken: "token" } as AgentSession;

void test("MANSA Pro lists the authenticated merchant catalog", async () => {
  let request: RequestInfo | URL = "";
  const result = await listMerchantCatalog(session, (input) => {
    request = input;
    return Promise.resolve(Response.json([]));
  });
  assert.deepEqual(result, []);
  assert.equal(request, "https://api.mansa.test/v1/merchant/catalog/products");
});

void test("MANSA Pro creates bounded options without merchant identity or stock", async () => {
  let body = "";
  await createMerchantCatalogOption(
    session,
    "11111111-1111-4111-8111-111111111111",
    {
      kind: "SUPPLEMENT",
      inputType: "SINGLE_SELECT",
      key: "taille",
      label: "Taille",
      required: true,
      values: ["M", "L"],
      displayOrder: 0,
      additionalPriceAmount: "500",
      additionalDurationMinutes: 0,
    },
    (_input, init) => {
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(Response.json({ id: "option" }));
    },
  );
  assert.match(body, /"values":\["M","L"\]/);
  assert.doesNotMatch(body, /merchantProfileId|ownerUserId|stock|quantity/);
  let updateBody = "";
  await updateMerchantCatalogOption(
    session,
    "22222222-2222-4222-8222-222222222222",
    { expectedVersion: 1, status: "ACTIVE" },
    (_input, init) => {
      if (typeof init?.body === "string") updateBody = init.body;
      return Promise.resolve(Response.json({ id: "option" }));
    },
  );
  assert.match(updateBody, /"expectedVersion":1/);
});

void test("MANSA Pro creates and versions variants without merchant identity or stock", async () => {
  let createUrl: RequestInfo | URL = "";
  let createBody = "";
  await createMerchantCatalogVariant(
    session,
    "11111111-1111-4111-8111-111111111111",
    {
      name: "Bleu M",
      attributes: { couleur: "Bleu", taille: "M" },
      priceAmount: "1200",
      currencyCode: "XOF",
    },
    (input, init) => {
      createUrl = input;
      if (typeof init?.body === "string") createBody = init.body;
      return Promise.resolve(Response.json({ id: "variant" }));
    },
  );
  assert.match(createUrl, /products\/11111111-1111-4111-8111-111111111111\/variants$/);
  assert.match(createBody, /"attributes":\{"couleur":"Bleu","taille":"M"\}/);
  assert.doesNotMatch(createBody, /merchantProfileId|ownerUserId|stock|quantity/);
  let updateBody = "";
  await updateMerchantCatalogVariant(
    session,
    "22222222-2222-4222-8222-222222222222",
    { expectedVersion: 2, status: "ACTIVE" },
    (_input, init) => {
      if (typeof init?.body === "string") updateBody = init.body;
      return Promise.resolve(Response.json({ id: "variant", version: 3 }));
    },
  );
  assert.match(updateBody, /"expectedVersion":2/);
});

void test("MANSA Pro manages categories without client-owned merchant identity", async () => {
  let body = "";
  const listed = await listMerchantCatalogCategories(session, () =>
    Promise.resolve(Response.json([])),
  );
  assert.deepEqual(listed, []);
  await createMerchantCatalogCategory(session, "Boissons", undefined, (_input, init) => {
    if (typeof init?.body === "string") body = init.body;
    return Promise.resolve(Response.json({ id: "category" }));
  });
  assert.match(body, /"name":"Boissons"/);
  assert.doesNotMatch(body, /merchantProfileId|ownerUserId/);
});

void test("MANSA Pro updates only the selected item with optimistic concurrency", async () => {
  let request: RequestInfo | URL = "";
  let method = "";
  let body = "";
  await updateMerchantCatalogItem(
    session,
    "11111111-1111-4111-8111-111111111111",
    { expectedVersion: 3, status: "ACTIVE" },
    (input, init) => {
      request = input;
      method = init?.method ?? "";
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(Response.json({ id: "item", status: "ACTIVE", version: 4 }));
    },
  );
  assert.equal(
    request,
    "https://api.mansa.test/v1/merchant/catalog/products/11111111-1111-4111-8111-111111111111",
  );
  assert.equal(method, "PATCH");
  assert.match(body, /"expectedVersion":3/);
  assert.doesNotMatch(body, /merchantProfileId|ownerUserId/);
});

void test("MANSA Pro sends a catalog draft without client-owned merchant identity", async () => {
  let body = "";
  await createMerchantCatalogItem(
    session,
    {
      type: "PRODUCT",
      name: "Café",
      description: "Café local",
      barcode: "1234567890123",
      priceAmount: "500",
      currencyCode: "XOF",
      unit: "tasse",
    },
    (_input, init) => {
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(Response.json({ id: "item" }));
    },
  );
  assert.match(body, /"name":"Café"/);
  assert.match(body, /"description":"Café local"/);
  assert.match(body, /"barcode":"1234567890123"/);
  assert.doesNotMatch(body, /merchantProfileId|ownerUserId|status/);
});
