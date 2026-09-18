/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";

import type { ClientSession } from "../src/api/client-session";
import { searchWalletAnnotations } from "../src/api/wallet";

const session = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet/id",
} satisfies ClientSession;

test("wallet annotation search encodes its query and cursor and authenticates the request", async () => {
  let requestedUrl = "";
  let authorization = "";
  const result = await searchWalletAnnotations(
    session,
    "équipe & travail",
    "11111111-1111-4111-8111-111111111111",
    (url, init) => {
      requestedUrl = typeof url === "string" ? url : url instanceof URL ? url.toString() : url.url;
      authorization = String(new Headers(init?.headers).get("authorization"));
      return Promise.resolve(
        new Response(JSON.stringify({ items: [], nextCursor: null }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    },
  );

  assert.match(requestedUrl, /wallet%2Fid\/history\/annotations/);
  assert.match(requestedUrl, /query=%C3%A9quipe%20%26%20travail/);
  assert.match(requestedUrl, /cursor=11111111-1111-4111-8111-111111111111/);
  assert.equal(authorization, "Bearer access-token");
  assert.deepEqual(result, { items: [], nextCursor: null });
});
