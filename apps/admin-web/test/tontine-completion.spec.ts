import assert from "node:assert/strict";
import test from "node:test";
import { completionRequest, parseCompletion } from "../src/tontine/tontine-completion";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set(["tontine.completion.execute", "tontine.completion.configure"]),
  },
};
const context = { reference: "tnt_test", countryCode: "ML", environment: "SANDBOX" };
const record = {
  publicReference: "tnt_test",
  status: "ACTIVE",
  mode: "MANUAL",
  blockers: [],
  roundCount: 2,
};
void test("completion refuses malformed or substituted dossiers", async () => {
  assert.throws(() => parseCompletion({ ...record, mode: "unknown" }));
  assert.throws(() => parseCompletion({ ...record, blockers: [12] }));
  assert.throws(() => parseCompletion({ ...record, roundCount: -1 }));
  await assert.rejects(
    completionRequest(session, context, "READ", undefined, () =>
      Promise.resolve(Response.json({ ...record, publicReference: "tnt_other" })),
    ),
  );
});
void test("completion requests are authenticated, uncached and send only the command fields", async () => {
  let calls = 0;
  const fetcher: typeof fetch = (_url, init) => {
    calls++;
    assert.ok(init);
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.ok(typeof init.body === "string");
    assert.deepEqual(JSON.parse(init.body), {
      countryCode: "ML",
      environment: "SANDBOX",
      note: "Close settled cycle",
    });
    return Promise.resolve(Response.json({ status: "COMPLETED" }));
  };
  await completionRequest(
    session,
    context,
    "COMPLETE",
    { mode: "MANUAL", note: "Close settled cycle" },
    fetcher,
  );
  assert.equal(calls, 1);
  await assert.rejects(
    completionRequest(
      { ...session, access: { ...session.access, mfaVerified: false } },
      context,
      "COMPLETE",
      { mode: "MANUAL", note: "Close settled cycle" },
      fetcher,
    ),
  );
  await assert.rejects(
    completionRequest(
      { ...session, apiBaseUrl: "http://remote.invalid" },
      context,
      "READ",
      undefined,
      fetcher,
    ),
  );
  assert.equal(calls, 1);
});
void test("a failed completion never fabricates a successful response", async () => {
  await assert.rejects(
    completionRequest(
      session,
      context,
      "COMPLETE",
      { mode: "MANUAL", note: "Close settled cycle" },
      () => Promise.resolve(Response.json({}, { status: 409 })),
    ),
  );
});
