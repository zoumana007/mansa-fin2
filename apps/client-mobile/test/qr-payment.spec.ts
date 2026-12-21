import assert from "node:assert/strict";
import test from "node:test";
import {
  canUseQrPayment,
  createQrPaymentIdempotencyKey,
  isMerchantQrCurrent,
  MansaApiError,
  normalizeMerchantQrPayload,
  parseCompletedQrPayment,
  payMerchantQr,
  resolveMerchantQr,
  verifyPendingMerchantQr,
} from "../src/api/qr-payment";

void test("pending QR is checked through the non-debit route", async () => {
  const command = {
    payerWalletId: "wallet",
    qrPayload: "mqr_payload",
    idempotencyKey: "original-key",
    description: "Paiement QR",
  };
  const result = await verifyPendingMerchantQr(
    "https://api.mansa.test",
    "token",
    command,
    (input, init) => {
      assert.equal(input, "https://api.mansa.test/v1/payments/qr/resolve-pending");
      assert.equal(init?.body, JSON.stringify(command));
      return Promise.resolve(Response.json({ state: "NOT_EXECUTED" }));
    },
  );
  assert.deepEqual(result, { state: "NOT_EXECUTED" });
});

void test("QR confirmation requires a completed response, an issued receipt reference and exact amounts", () => {
  const payment = {
    id: "one",
    publicReference: "pay_test",
    status: "COMPLETED",
    amount: "9007199254740993",
    feeAmount: "0",
    currencyCode: "XOF",
    receiptReference: "rcp_test",
  };
  assert.deepEqual(parseCompletedQrPayment(payment), payment);
  for (const fields of [
    { status: "PROCESSING" },
    { receiptReference: null },
    { amount: 900 },
    { currencyCode: "xof" },
  ]) {
    assert.throws(() => parseCompletedQrPayment({ ...payment, ...fields }));
  }
});

void test("QR scanner accepts only bounded Mansa merchant payloads", () => {
  const valid = `mqr_${"a".repeat(120)}`;
  assert.equal(normalizeMerchantQrPayload(`  ${valid}\n`), valid);
  assert.equal(normalizeMerchantQrPayload("https://malicious.test/qr"), null);
  assert.equal(normalizeMerchantQrPayload(`mqr_${"a".repeat(4000)}`), null);
});

void test("QR payment is unavailable offline or without an authenticated session", () => {
  assert.equal(canUseQrPayment("offline", true), false);
  assert.equal(canUseQrPayment("recovering", true), false);
  assert.equal(canUseQrPayment("online", false), false);
  assert.equal(canUseQrPayment("online", true), true);
});

void test("QR API sends the bearer token only to the configured Mansa endpoint", async () => {
  const calls: { input: string; init: RequestInit | undefined }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ input: url, init });
    return Promise.resolve(
      new Response(
        JSON.stringify({
          qrReference: "mqr_test",
          merchant: { reference: "mrc_test", tradeName: "Commerce", categoryCode: "SHOP" },
          amount: "1000",
          currencyCode: "XOF",
          transactionReference: "sale-test",
          expiresAt: "2026-08-10T12:00:00.000Z",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  }) as typeof fetch;
  await resolveMerchantQr("https://api.mansa.test/", "access-token", "mqr_payload", fetcher);
  const call = calls[0];
  if (call === undefined) assert.fail("QR resolve request was not sent");
  assert.equal(call.input, "https://api.mansa.test/v1/merchants/qr/resolve");
  assert.equal(new Headers(call.init?.headers).get("authorization"), "Bearer access-token");
  assert.equal(call.init?.redirect, "error");
  assert.equal(call.init.cache, "no-store");
});

void test("QR resolution rejects malformed merchant details before presenting a payment", async () => {
  const body = {
    qrReference: "mqr_test",
    merchant: { reference: "mrc_test", tradeName: "Commerce", categoryCode: "SHOP" },
    amount: "9007199254740993",
    currencyCode: "XOF",
    transactionReference: "sale-test",
    expiresAt: "2030-01-01T12:00:00.000Z",
  };
  const resolve = (payload: unknown) =>
    resolveMerchantQr("https://api.mansa.test", "token", "mqr_payload", () =>
      Promise.resolve(Response.json(payload)),
    );
  assert.deepEqual(await resolve(body), body);
  for (const patch of [
    { merchant: null },
    { amount: "0" },
    { currencyCode: "xof" },
    { expiresAt: "invalid" },
    { transactionReference: "" },
  ]) {
    await assert.rejects(resolve({ ...body, ...patch }), /pas été confirmés/u);
  }
  const expiry = Date.parse(body.expiresAt);
  assert.equal(isMerchantQrCurrent(body.expiresAt, expiry - 1), true);
  assert.equal(isMerchantQrCurrent(body.expiresAt, expiry), false);
});

void test("QR API refuses to send credentials to an insecure remote destination", async () => {
  await assert.rejects(
    resolveMerchantQr("http://api.mansa.test", "token", "mqr_payload", () =>
      assert.fail("HTTP distant interdit"),
    ),
    /Destination/u,
  );
});

void test("QR payment preserves the caller idempotency key and surfaces API conflicts", async () => {
  const key = createQrPaymentIdempotencyKey(1000, 0.25);
  let sentBody = "";
  const successFetcher = ((_input: URL | RequestInfo, init?: RequestInit) => {
    if (typeof init?.body !== "string") assert.fail("QR payment body must be JSON");
    assert.equal(new Headers(init.headers).get("idempotency-key"), key);
    sentBody = init.body;
    return Promise.resolve(
      new Response(
        JSON.stringify({
          id: "payment-id",
          publicReference: "pay_test",
          status: "COMPLETED",
          amount: "1000",
          feeAmount: "0",
          currencyCode: "XOF",
          receiptReference: "rcp_test",
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      ),
    );
  }) as typeof fetch;
  await payMerchantQr(
    "https://api.mansa.test",
    "access-token",
    {
      payerWalletId: "wallet-id",
      qrPayload: "mqr_payload",
      idempotencyKey: key,
      description: "Paiement QR sale-test",
    },
    successFetcher,
  );
  const parsed: unknown = JSON.parse(sentBody);
  if (typeof parsed !== "object" || parsed === null || !("idempotencyKey" in parsed))
    assert.fail("QR payment idempotency key is missing");
  assert.equal(parsed.idempotencyKey, key);

  const conflictFetcher = (() =>
    Promise.resolve(
      new Response(JSON.stringify({ message: "Merchant QR was already consumed" }), {
        status: 409,
        headers: { "content-type": "application/json" },
      }),
    )) as typeof fetch;
  await assert.rejects(
    payMerchantQr(
      "https://api.mansa.test",
      "access-token",
      {
        payerWalletId: "wallet-id",
        qrPayload: "mqr_payload",
        idempotencyKey: key,
        description: "Paiement QR sale-test",
      },
      conflictFetcher,
    ),
    (error: unknown) => error instanceof MansaApiError && error.status === 409,
  );
});
