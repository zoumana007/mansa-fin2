import assert from "node:assert/strict";
import test from "node:test";
import { getControlTransferTrace } from "../src/transfer/transfer-client";
import type { ControlSession } from "../src/auth/control-session";

function session(permissions: string[], mfaVerified = true): ControlSession {
  return {
    accessToken: "test-token",
    apiBaseUrl: "https://api.mansa.test/",
    access: { authenticated: true, mfaVerified, permissions: new Set(permissions) },
  };
}

void test("transfer trace fails closed without MFA and both trace permissions", async () => {
  const fetcher = (() => {
    assert.fail("Unauthorized network call");
  }) as typeof fetch;
  for (const context of [
    session([]),
    session(["transfer.read"], false),
    session(["transfer.read"]),
    session(["transfer.audit.read"]),
  ]) {
    await assert.rejects(getControlTransferTrace(context, "transfer-id", fetcher));
  }
});

void test("transfer trace uses the authenticated read-only admin route", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const fetcher = ((url: string, init?: RequestInit) => {
    requestUrl = url;
    requestInit = init;
    return Promise.resolve(new Response("{}", { status: 200 }));
  }) as typeof fetch;

  await getControlTransferTrace(
    session(["transfer.read", "transfer.audit.read"]),
    "id/value",
    fetcher,
  );

  assert.equal(requestUrl, "https://api.mansa.test/v1/transfers/id%2Fvalue/admin");
  if (requestInit === undefined) assert.fail("Missing transfer trace request options");
  assert.equal(requestInit.cache, "no-store");
  assert.equal(new Headers(requestInit.headers).get("authorization"), "Bearer test-token");
});
