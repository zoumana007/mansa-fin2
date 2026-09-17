import assert from "node:assert/strict";
import test from "node:test";

import { listPasskeys, revokePasskey } from "../src/api/passkeys";
import type { ClientSession } from "../src/api/client-session";

const session: ClientSession = {
  accessToken: "token",
  apiBaseUrl: "https://api.example.test/",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};

test("passkeys list uses the authenticated identity endpoint", async () => {
  let url = "";
  let authorization = "";
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    authorization = new Headers(init?.headers).get("authorization") ?? "";
    return new Response(JSON.stringify([{ id: "pk-1", name: "Mac", deviceType: "multiDevice", backedUp: true, createdAt: "2026-09-17T00:00:00.000Z", lastUsedAt: null }]), { status: 200, headers: { "content-type": "application/json" } });
  };

  const passkeys = await listPasskeys(session, fetcher);
  assert.equal(url, "https://api.example.test/v1/identity/passkeys");
  assert.equal(authorization, "Bearer token");
  assert.equal(passkeys[0]?.id, "pk-1");
});

test("passkey revoke sends an explicit reason and no credential secret", async () => {
  let body: unknown = null;
  const fetcher: typeof fetch = async (_input, init) => {
    body = JSON.parse(String(init?.body));
    return new Response(null, { status: 204 });
  };

  await revokePasskey(session, "pk-1", "Révocation utilisateur", fetcher);
  assert.deepEqual(body, { reason: "Révocation utilisateur" });
});

test("passkey revoke surfaces MFA requirement", async () => {
  const fetcher: typeof fetch = async () => new Response(JSON.stringify({ message: "MFA required" }), { status: 403, headers: { "content-type": "application/json" } });
  await assert.rejects(() => revokePasskey(session, "pk-1", "Révocation utilisateur", fetcher), /authentification forte/i);
});
