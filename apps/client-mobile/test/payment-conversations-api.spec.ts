import assert from "node:assert/strict";
import test from "node:test";

import {
  getPaymentConversationEnvelopes,
  submitPaymentConversationEnvelopes,
} from "../src/api/payment-conversations";

void test("conversation client transport submits opaque envelopes only", async () => {
  let received: unknown;
  await submitPaymentConversationEnvelopes(
    { apiBaseUrl: "https://api.example.test", accessToken: "token", payerWalletId: "wallet" },
    "pcv_test",
    {
      clientMessageId: "11111111-1111-4111-8111-111111111111",
      envelopes: [
        {
          recipientKeyId: "22222222-2222-4222-8222-222222222222",
          algorithm: "X25519_XSALSA20_POLY1305_V1",
          nonce: "a".repeat(16),
          ciphertext: "b".repeat(40),
        },
      ],
    },
    async (_url, request) => {
      await Promise.resolve();
      const body = request?.body;
      if (typeof body !== "string") throw new Error("Conversation request body must be JSON");
      received = JSON.parse(body);
      return new Response(
        JSON.stringify({ publicReference: "pcm_test", createdAt: "2026-10-04T00:00:00.000Z" }),
        {
          status: 201,
          headers: { "content-type": "application/json" },
        },
      );
    },
  );
  assert.deepEqual(received, {
    clientMessageId: "11111111-1111-4111-8111-111111111111",
    envelopes: [
      {
        recipientKeyId: "22222222-2222-4222-8222-222222222222",
        algorithm: "X25519_XSALSA20_POLY1305_V1",
        nonce: "a".repeat(16),
        ciphertext: "b".repeat(40),
      },
    ],
  });
});

void test("conversation envelope history requests an opaque cursor", async () => {
  let requestedUrl = "";
  await getPaymentConversationEnvelopes(
    { apiBaseUrl: "https://api.example.test", accessToken: "token", payerWalletId: "wallet" },
    "pcv_test",
    "11111111-1111-4111-8111-111111111111",
    (url) => {
      assert.ok(typeof url === "string");
      requestedUrl = url;
      return Promise.resolve(
        new Response(JSON.stringify({ items: [], nextCursor: null }), {
          headers: { "content-type": "application/json" },
        }),
      );
    },
  );
  assert.match(requestedUrl, /messages\?before=11111111-1111-4111-8111-111111111111$/);
});
