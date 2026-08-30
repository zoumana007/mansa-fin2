import assert from "node:assert/strict";
import test from "node:test";
import type { AgentSession } from "../src/api/agent-session";
import { createMerchantCatalogItem, listMerchantCatalog } from "../src/api/merchant-catalog";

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

void test("MANSA Pro sends a catalog draft without client-owned merchant identity", async () => {
  let body = "";
  await createMerchantCatalogItem(
    session,
    { type: "PRODUCT", name: "Café", priceAmount: "500", currencyCode: "XOF", unit: "tasse" },
    (_input, init) => {
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(Response.json({ id: "item" }));
    },
  );
  assert.match(body, /"name":"Café"/);
  assert.doesNotMatch(body, /merchantProfileId|ownerUserId|status/);
});
