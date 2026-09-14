import assert from "node:assert/strict";
import test from "node:test";

import { getClientCapability } from "../src/api/capabilities.js";

void test("client capability API uses an authenticated opaque key route", async () => {
  let calledUrl = "";
  const decision = await getClientCapability(
    { accessToken: "token", apiBaseUrl: "https://api.mansa.test/", payerWalletId: "wallet" },
    "projectCalculator",
    (function (input, init) {
      calledUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const headers = init?.headers;
      const authorization = headers instanceof Headers ? headers.get("authorization") : Array.isArray(headers) ? Object.fromEntries(headers).authorization : headers?.authorization;
      assert.equal(authorization, "Bearer token");
      return Promise.resolve(new Response(JSON.stringify({ allowed: true, visible: true, mode: "ENABLED" }), { status: 200 }));
    }),
  );
  assert.equal(calledUrl, "https://api.mansa.test/v1/capabilities/projectCalculator");
  assert.equal(decision.allowed, true);
});
