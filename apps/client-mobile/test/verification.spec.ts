import assert from "node:assert/strict";
import test from "node:test";

import type { ClientSession } from "../src/api/client-session";
import { createClientVerificationChallenge } from "../src/api/verification";

void test("client contact verification uses the authenticated OTP challenge endpoint without exposing a code", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestUrl = "";
  let body: Record<string, unknown> | undefined;
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (typeof init?.body === "string") body = JSON.parse(init.body) as Record<string, unknown>;
    return Promise.resolve(
      new Response(
        JSON.stringify({
          challengeId: "challenge-id",
          channel: "SMS",
          expiresAt: "2026-09-13T12:05:00.000Z",
          maskedContact: "+223 •• •• 34 56",
          status: "SENT",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  }) as typeof fetch;

  const challenge = await createClientVerificationChallenge(
    session,
    {
      channel: "SMS",
      clientRequestId: "request-id-1234567890",
      contact: "+22376123456",
      contactType: "PHONE",
      countryCode: "ML",
      purpose: "SIGNUP_PHONE_VERIFY",
    },
    fetcher,
  );

  assert.equal(requestUrl, "https://api.mansa.test/v1/verification-challenges");
  assert.equal(body?.code, undefined);
  assert.equal(challenge.challengeId, "challenge-id");
});
