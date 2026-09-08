import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  createMansaTransfer,
  createTransferIdempotencyKey,
  getClientTransfers,
  majorAmountToMinor,
  quoteMansaTransfer,
  transferEstimatedCompletionLabel,
  transferStatusLabel,
} from "../src/api/transfers";

void test("transfer history uses the authenticated self-service endpoint", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestUrl = "";
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    return Promise.resolve(
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  assert.deepEqual(await getClientTransfers(session, fetcher), []);
  assert.equal(requestUrl, "https://api.mansa.test/v1/transfers/me");
});

void test("transfer statuses remain forward compatible", () => {
  assert.equal(transferStatusLabel("COMPLETED"), "Terminé");
  assert.equal(transferStatusLabel("REVERSED"), "Reversé");
  assert.equal(transferStatusLabel("FUTURE_STATUS"), "FUTURE_STATUS");
});

void test("transfer completion labels preserve unknown server values", () => {
  assert.equal(transferEstimatedCompletionLabel("IMMEDIATE"), "Immédiate");
  assert.equal(transferEstimatedCompletionLabel("NEXT_BANKING_DAY"), "NEXT_BANKING_DAY");
});

void test("transfer preview and confirmation preserve the quoted context", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  const calls: { body: Record<string, unknown>; url: string }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (typeof init?.body !== "string") assert.fail("Transfer request must contain JSON");
    calls.push({ body: JSON.parse(init.body) as Record<string, unknown>, url });
    return Promise.resolve(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  await quoteMansaTransfer(
    session,
    { senderWalletId: "wallet-id", recipientHandle: "recipient", amount: "5000" },
    fetcher,
  );
  await createMansaTransfer(
    session,
    {
      senderWalletId: "wallet-id",
      recipientHandle: "mansa_recipient",
      amount: "5000",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      idempotencyKey: "client-transfer-key",
    },
    fetcher,
  );

  assert.deepEqual(calls, [
    {
      url: "https://api.mansa.test/v1/transfers/mansa/quote",
      body: { senderWalletId: "wallet-id", recipientHandle: "recipient", amount: "5000" },
    },
    {
      url: "https://api.mansa.test/v1/transfers/mansa",
      body: {
        senderWalletId: "wallet-id",
        recipientHandle: "mansa_recipient",
        amount: "5000",
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        idempotencyKey: "client-transfer-key",
      },
    },
  ]);
});

void test("transfer amounts convert to minor units without floating-point arithmetic", () => {
  assert.equal(majorAmountToMinor("5 000", "XOF"), "5000");
  assert.equal(majorAmountToMinor("12,34", "EUR"), "1234");
  assert.equal(majorAmountToMinor("12,345", "EUR"), null);
  assert.equal(majorAmountToMinor("0", "XOF"), null);
  assert.equal(createTransferIdempotencyKey(1000, 0.25), "client-transfer-rs-9");
});
