import assert from "node:assert/strict";
import test from "node:test";

import type { ClientSession } from "../src/api/client-session.js";
import {
  createClientSavingsVault,
  fundClientSavingsVault,
  listClientSavingsVaults,
  withdrawClientSavingsVault,
} from "../src/api/savings.js";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};

void test("savings API uses authenticated bounded vault routes", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push(init === undefined ? { url } : { url, init });
    return Promise.resolve(
      new Response(
        JSON.stringify(
          url.endsWith("/fund") || url.endsWith("/withdraw")
            ? { id: "ledger-transaction", status: "POSTED" }
            : init?.method === "POST"
              ? { id: "created-vault" }
              : [],
        ),
        { status: 200 },
      ),
    );
  }) as typeof fetch;
  assert.deepEqual(await listClientSavingsVaults(session, fetcher), []);
  await createClientSavingsVault(
    session,
    {
      sourceWalletId: "wallet-a",
      title: "Urgence",
      category: "urgence",
      idempotencyKey: "create-vault-a",
    },
    fetcher,
  );
  await fundClientSavingsVault(
    session,
    "vault-a",
    { walletId: "wallet-a", amount: "100", idempotencyKey: "fund-vault-a" },
    fetcher,
  );
  await withdrawClientSavingsVault(
    session,
    "vault-a",
    { walletId: "wallet-a", amount: "100", idempotencyKey: "withdraw-vault-a" },
    fetcher,
  );
  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/savings");
  assert.equal(requests[1]?.init?.method, "POST");
  assert.equal(requests[2]?.url, "https://api.mansa.test/v1/savings/vault-a/fund");
  assert.equal(requests[3]?.url, "https://api.mansa.test/v1/savings/vault-a/withdraw");
  assert.equal(new Headers(requests[2].init?.headers).get("Idempotency-Key"), "fund-vault-a");
  assert.equal(new Headers(requests[3].init?.headers).get("Idempotency-Key"), "withdraw-vault-a");
  assert.equal(new Headers(requests[1].init.headers).has("Idempotency-Key"), false);
  assert.equal(
    requests.every(
      (request) =>
        request.init?.headers instanceof Headers || typeof request.init?.headers === "object",
    ),
    true,
  );
});
