import assert from "node:assert/strict";
import test from "node:test";
import {
  cancelMerchantQr,
  createMerchantQr,
  listMerchantQr,
  MerchantQrApiError,
} from "../src/api/merchant-qr";

const session = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test",
  merchant: {
    id: "merchant-id",
    publicReference: "mrc_boutique",
    tradeName: "Boutique A",
    status: "ACTIVE",
    kybStatus: "APPROVED",
    currencyCode: "XOF",
  },
};

void test("MANSA Pro creates a signed merchant QR with the authenticated session", async () => {
  let request: { url: string; init: RequestInit | undefined } | undefined;
  const fetcher: typeof fetch = (input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    request = { url, init };
    return Promise.resolve(
      new Response(
        '{"qrReference":"mqr_one","qrPayload":"signed-payload","expiresAt":"2090-01-01T00:00:00.000Z"}',
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
  };
  const result = await createMerchantQr(
    session,
    { amount: "1000", transactionReference: "sale-0001", expirationSeconds: 120 },
    fetcher,
  );
  assert.equal(result.qrReference, "mqr_one");
  assert.ok(request);
  assert.equal(request.url, "https://api.mansa.test/v1/merchants/me/qr/dynamic");
  assert.equal(new Headers(request.init?.headers).get("authorization"), "Bearer access-token");
  const requestBody = request.init?.body;
  if (typeof requestBody !== "string") {
    throw new TypeError("Expected a JSON request body");
  }
  assert.deepEqual(JSON.parse(requestBody), {
    amount: "1000",
    transactionReference: "sale-0001",
    expirationSeconds: 120,
  });
});

void test("MANSA Pro loads authoritative QR activity and propagates API errors", async () => {
  const listFetcher: typeof fetch = () =>
    Promise.resolve(
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
  const list = await listMerchantQr(session, listFetcher);
  assert.deepEqual(list, []);
  const errorFetcher: typeof fetch = () =>
    Promise.resolve(
      new Response('{"message":"KYB required"}', {
        status: 400,
        headers: { "content-type": "application/json" },
      }),
    );
  await assert.rejects(
    createMerchantQr(
      session,
      { amount: "1000", transactionReference: "sale-0001", expirationSeconds: 120 },
      errorFetcher,
    ),
    (error: unknown) =>
      error instanceof MerchantQrApiError &&
      error.status === 400 &&
      error.message === "KYB required",
  );
});

void test("MANSA Pro cancels an active merchant QR through the audited API", async () => {
  let request: { url: string; init: RequestInit | undefined } | undefined;
  const fetcher: typeof fetch = (input, init) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    request = { url, init };
    return Promise.resolve(
      new Response(
        '{"id":"qr-id","publicReference":"mqr_one","status":"CANCELLED","amount":"1000","currencyCode":"XOF","transactionReference":"sale-0001","expiresAt":"2090-01-01T00:00:00.000Z","createdAt":"2089-01-01T00:00:00.000Z","paymentReference":null}',
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  };
  const result = await cancelMerchantQr(session, "qr-id", "Erreur de saisie", fetcher);
  assert.equal(result.status, "CANCELLED");
  assert.ok(request);
  assert.ok(request.init);
  assert.equal(request.url, "https://api.mansa.test/v1/merchants/me/qr/qr-id/cancel");
  assert.equal(request.init.method, "PATCH");
  const requestBody = request.init.body;
  if (typeof requestBody !== "string") throw new TypeError("Expected a JSON request body");
  assert.deepEqual(JSON.parse(requestBody), { reason: "Erreur de saisie" });
});
