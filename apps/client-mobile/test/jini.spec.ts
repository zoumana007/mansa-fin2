import assert from "node:assert/strict";
import test from "node:test";
import { resolveJiniContext } from "../src/api/jini";

const session = {
  accessToken: "token",
  apiBaseUrl: "https://api.example.test/",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};

void test("resolveJiniContext sends only contextual metadata", async () => {
  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const fetcher: typeof fetch = (input, init) => {
    capturedUrl = new Request(input).url;
    capturedInit = init;
    return Promise.resolve(
      new Response(
        JSON.stringify({
          schemaVersion: 1,
          surface: "CLIENT_MOBILE",
          route: "FINANCES",
          language: "fr",
          countryCode: "ML",
          appVersion: "0.0.0",
          resolvedAt: "2026-09-17T00:00:00.000Z",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  };

  const result = await resolveJiniContext(session, "FINANCES", fetcher);

  assert.equal(capturedUrl, "https://api.example.test/v1/jini/context");
  assert.equal(capturedInit?.method, "POST");
  assert.equal((capturedInit.headers as Record<string, string>).authorization, "Bearer token");
  assert.deepEqual(JSON.parse(typeof capturedInit.body === "string" ? capturedInit.body : "null"), {
    route: "FINANCES",
    language: "fr",
    appVersion: "0.0.0",
  });
  assert.equal(result.countryCode, "ML");
});

void test("resolveJiniContext surfaces backend errors", async () => {
  const fetcher: typeof fetch = () =>
    Promise.resolve(
      new Response(JSON.stringify({ message: "Jini disabled" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );

  await assert.rejects(() => resolveJiniContext(session, "HOME", fetcher), /Jini disabled/);
});
