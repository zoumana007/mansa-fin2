import assert from "node:assert/strict";
import test from "node:test";

import { getClientLoyalty, parseClientLoyaltyRuntime } from "../src/api/loyalty";
import type { ClientSession } from "../src/api/client-session";

const session: ClientSession = {
  accessToken: "token",
  apiBaseUrl: "https://api.example.test/",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};

void test("loyalty uses the authenticated self-service endpoint", async () => {
  let requestUrl = "";
  const fetcher: typeof fetch = (input) => {
    requestUrl = new Request(input).url;
    return Promise.resolve(
      new Response(JSON.stringify({ memberships: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  };
  assert.deepEqual(await getClientLoyalty(session, fetcher), { memberships: [] });
  assert.equal(requestUrl, "https://api.example.test/v1/loyalty/me");
});

void test("loyalty rejects malformed point balances instead of inventing a display value", () => {
  assert.throws(() =>
    parseClientLoyaltyRuntime({
      memberships: [
        {
          id: "membership",
          program: { name: "Mansa" },
          points: { balance: 12, pendingBalance: "0" },
          history: [],
        },
      ],
    }),
  );
});
