import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  archiveClientAddress,
  createClientAddress,
  getClientAddressMode,
  listClientAddresses,
  removeClientAddressLocation,
  updateClientAddress,
} from "../src/api/addresses";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-id",
};

const address = {
  label: "Domicile",
  recipientName: "Mansa Client",
  line1: "Rue principale",
  line2: null,
  city: "Bamako",
  region: null,
  postalCode: null,
  countryCode: "ML",
  isDelivery: true,
};

void test("client address routes are authenticated and owner-scoped", async () => {
  const calls: { url: string; method: string; body: string | null }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    calls.push({
      url,
      method: init?.method ?? "GET",
      body: typeof init?.body === "string" ? init.body : null,
    });
    return Promise.resolve(
      new Response(JSON.stringify({ id: "address-id" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;

  await listClientAddresses(session, fetcher);
  await createClientAddress(session, address, fetcher);
  await updateClientAddress(session, "address/id", { isDelivery: false }, fetcher);
  await archiveClientAddress(session, "address/id", fetcher);
  await getClientAddressMode(session, "ml", fetcher);
  await removeClientAddressLocation(session, "address/id", fetcher);

  assert.deepEqual(
    calls.map(({ url, method }) => ({ url, method })),
    [
      { url: "https://api.mansa.test/v1/profiles/me/addresses", method: "GET" },
      { url: "https://api.mansa.test/v1/profiles/me/addresses", method: "POST" },
      { url: "https://api.mansa.test/v1/profiles/me/addresses/address%2Fid", method: "PUT" },
      { url: "https://api.mansa.test/v1/profiles/me/addresses/address%2Fid", method: "DELETE" },
      { url: "https://api.mansa.test/v1/address-modes/ML", method: "GET" },
      {
        url: "https://api.mansa.test/v1/profiles/me/addresses/address%2Fid/location",
        method: "DELETE",
      },
    ],
  );
  assert.deepEqual(JSON.parse(calls[1]?.body ?? "{}"), address);
});
