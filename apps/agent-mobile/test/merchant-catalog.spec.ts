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
import {
  createMerchantInventoryMovement,
  createMerchantInventoryCount,
  listMerchantInventoryAlerts,
  listMerchantInventoryBalances,
  listMerchantInventoryCounts,
  recordMerchantInventoryCountLine,
  reviewMerchantInventoryCount,
  updateMerchantInventoryThresholds,
  validateMerchantInventoryCount,
} from "../src/api/merchant-inventory";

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

void test("MANSA Pro records idempotent tenant-derived inventory movements", async () => {
  let headers: HeadersInit | undefined;
  let body = "";
  await createMerchantInventoryMovement(
    session,
    {
      locationId: "11111111-1111-4111-8111-111111111111",
      catalogItemId: "22222222-2222-4222-8222-222222222222",
      type: "SALE",
      bucket: "AVAILABLE",
      quantityDelta: "-2",
      expectedVersion: 3,
    },
    "inventory-33333333-3333-4333-8333-333333333333",
    (_input, init) => {
      headers = init?.headers;
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(Response.json({ id: "movement" }));
    },
  );
  assert.equal(
    new Headers(headers).get("idempotency-key"),
    "inventory-33333333-3333-4333-8333-333333333333",
  );
  assert.match(body, /"quantityDelta":"-2"/);
  assert.match(body, /"expectedVersion":3/);
  assert.doesNotMatch(body, /merchantProfileId|ownerUserId|quantityAfter/);
  let url: RequestInfo | URL = "";
  await listMerchantInventoryBalances(session, (input) => {
    url = input;
    return Promise.resolve(Response.json([]));
  });
  assert.equal(url, "https://api.mansa.test/v1/merchant/inventory/balances");
});

void test("MANSA Pro reads stock alerts and versions threshold changes", async () => {
  let alertUrl: RequestInfo | URL = "";
  await listMerchantInventoryAlerts(session, (input) => {
    alertUrl = input;
    return Promise.resolve(Response.json([]));
  });
  assert.equal(alertUrl, "https://api.mansa.test/v1/merchant/inventory/alerts");

  let updateUrl: RequestInfo | URL = "";
  let updateMethod = "";
  let updateBody = "";
  await updateMerchantInventoryThresholds(
    session,
    "11111111-1111-4111-8111-111111111111",
    { expectedVersion: 4, minimumQuantity: "3", maximumQuantity: null },
    (input, init) => {
      updateUrl = input;
      updateMethod = init?.method ?? "";
      if (typeof init?.body === "string") updateBody = init.body;
      return Promise.resolve(Response.json({ id: "balance" }));
    },
  );
  assert.equal(
    updateUrl,
    "https://api.mansa.test/v1/merchant/inventory/balances/11111111-1111-4111-8111-111111111111/thresholds",
  );
  assert.equal(updateMethod, "PATCH");
  assert.match(updateBody, /"expectedVersion":4/);
  assert.match(updateBody, /"minimumQuantity":"3"/);
  assert.match(updateBody, /"maximumQuantity":null/);
  assert.doesNotMatch(updateBody, /merchantProfileId|ownerUserId|availableQuantity/);
});

void test("MANSA Pro drives a versioned physical inventory without merchant identity", async () => {
  const calls: { url: string; method: string; body: string }[] = [];
  const requestUrl = (input: RequestInfo | URL) =>
    typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const fetcher: typeof fetch = (input, init) => {
    calls.push({
      url: requestUrl(input),
      method: init?.method ?? "",
      body: typeof init?.body === "string" ? init.body : "",
    });
    return Promise.resolve(Response.json({ id: "count", lines: [] }));
  };
  await listMerchantInventoryCounts(session, (input) => {
    calls.push({ url: requestUrl(input), method: "GET", body: "" });
    return Promise.resolve(Response.json([]));
  });
  await createMerchantInventoryCount(
    session,
    { locationId: "11111111-1111-4111-8111-111111111111", label: "Mensuel" },
    fetcher,
  );
  await recordMerchantInventoryCountLine(
    session,
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    { expectedVersion: 2, countedQuantity: "7", reason: "Écart vérifié" },
    fetcher,
  );
  await reviewMerchantInventoryCount(session, "22222222-2222-4222-8222-222222222222", 3, fetcher);
  await validateMerchantInventoryCount(
    session,
    "22222222-2222-4222-8222-222222222222",
    { expectedVersion: 4, reason: "Comptage contrôlé" },
    fetcher,
  );
  assert.equal(calls[0]?.url, "https://api.mansa.test/v1/merchant/inventory/counts");
  assert.deepEqual(
    calls.map(({ method }) => method),
    ["GET", "POST", "PATCH", "POST", "POST"],
  );
  assert.match(calls[2]?.body ?? "", /"countedQuantity":"7"/);
  assert.match(calls[4]?.body ?? "", /"expectedVersion":4/);
  assert.doesNotMatch(
    calls.map(({ body }) => body).join(""),
    /merchantProfileId|ownerUserId|availableQuantity/,
  );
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
