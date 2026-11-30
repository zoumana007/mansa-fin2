import assert from "node:assert/strict";
import test from "node:test";

import type { ClientSession } from "../src/api/client-session";
import {
  cancelClientPrivacyRequest,
  createClientPrivacyRequest,
  listClientPrivacyRequests,
} from "../src/api/privacy";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-id",
};

void test("privacy requests stay authenticated, scoped and versioned", async () => {
  const requests: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push({ url, init });
    return Promise.resolve(
      new Response(
        JSON.stringify(init?.method === "POST" ? { id: "request-id", version: 1 } : []),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  }) as typeof fetch;

  await listClientPrivacyRequests(session, fetcher);
  await createClientPrivacyRequest(
    session,
    {
      type: "PORTABILITY",
      description: "Je demande une copie de mes données.",
      idempotencyKey: "privacy-key",
    },
    fetcher,
  );
  await cancelClientPrivacyRequest(session, { id: "request-id", version: 1 }, fetcher);

  assert.deepEqual(
    requests.map(({ url }) => url),
    [
      "https://api.mansa.test/v1/privacy/requests/me",
      "https://api.mansa.test/v1/privacy/requests/me",
      "https://api.mansa.test/v1/privacy/requests/me/request-id/cancel",
    ],
  );
  assert.equal(new Headers(requests[0]?.init?.headers).get("authorization"), "Bearer access-token");
  const createBody = requests[1]?.init?.body;
  if (typeof createBody !== "string") assert.fail("The create request must have a JSON body");
  assert.deepEqual(JSON.parse(createBody), {
    type: "PORTABILITY",
    description: "Je demande une copie de mes données.",
    idempotencyKey: "privacy-key",
  });
  const cancelBody = requests[2]?.init?.body;
  if (typeof cancelBody !== "string") assert.fail("The cancel request must have a JSON body");
  assert.deepEqual(JSON.parse(cancelBody), { expectedVersion: 1 });
});
