import assert from "node:assert/strict";
import test from "node:test";
import {
  prepareWalletStatementRequest,
  requestWalletStatement,
} from "../src/api/wallet-statements";

const session = {
  apiBaseUrl: "https://api.mansa.test/",
  accessToken: "private-token",
  payerWalletId: "unused",
};
const input = {
  walletId: "11111111-1111-4111-8111-111111111111",
  requestKey: "22222222-2222-4222-8222-222222222222",
  periodStart: "2026-01-01T00:00:00.000Z",
  periodEnd: "2026-02-01T00:00:00.000Z",
};
const result = {
  ...input,
  kind: "WALLET_LEDGER_STATEMENT_V1",
  version: 1,
  publicReference: `fnd_${"a".repeat(40)}`,
  sourceSnapshotHash: "b".repeat(64),
  status: "GENERATING",
  officiallyIssued: false,
  artifactArchived: false,
};
const reply = (payload: unknown, status = 200) =>
  (() => Promise.resolve(new Response(JSON.stringify(payload), { status }))) as typeof fetch;

void test("statement intent is immutable, rejects malformed periods and retains no extra fields", () => {
  const intent = prepareWalletStatementRequest({ ...input, amount: "999" } as typeof input);
  assert.equal(Object.isFrozen(intent), true);
  assert.deepEqual(intent, input);
  for (const patch of [
    { walletId: "../other" },
    { requestKey: input.requestKey.replace("4222", "1222") },
    { periodStart: "2026-02-30T00:00:00.000Z" },
    { periodStart: "2026-01-01T01:00:00+01:00" },
    { periodEnd: input.periodStart },
    { periodEnd: "2025-12-31T00:00:00.000Z" },
    { periodEnd: "2027-03-01T00:00:00.000Z" },
  ])
    assert.throws(() =>
      prepareWalletStatementRequest({ ...input, ...patch }, Date.parse("2026-10-18T00:00:00.000Z")),
    );
});

void test("statement creation authenticates, sends only period/key and exposes no raw financial snapshot", async () => {
  const fetcher: typeof fetch = (url, init) => {
    assert.equal(
      url,
      `https://api.mansa.test/v1/financial-documents/me/wallets/${input.walletId}/statements`,
    );
    assert.equal(init?.method, "POST");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer private-token");
    assert.ok(typeof init.body === "string");
    assert.deepEqual(JSON.parse(init.body), {
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      requestKey: input.requestKey,
    });
    return Promise.resolve(
      new Response(JSON.stringify({ ...result, openingAtoms: "999999999999999999999", lines: [] })),
    );
  };
  assert.deepEqual(await requestWalletStatement(session, input, fetcher), {
    publicReference: result.publicReference,
    sourceSnapshotHash: result.sourceSnapshotHash,
    status: "GENERATING",
    officiallyIssued: false,
    artifactArchived: false,
  });
});

void test("retry after an uncertain network failure keeps the identical intent and idempotency key", async () => {
  const intent = prepareWalletStatementRequest(input);
  const bodies: unknown[] = [];
  const fetcher: typeof fetch = (_url, init) => {
    bodies.push(init?.body);
    if (bodies.length === 1) return Promise.reject(new Error("Network timeout"));
    return Promise.resolve(new Response(JSON.stringify(result)));
  };
  await assert.rejects(requestWalletStatement(session, intent, fetcher));
  await requestWalletStatement(session, intent, fetcher);
  assert.equal(bodies[0], bodies[1]);
});

void test("statement response cannot fabricate issuance, switch scope or return an unsafe reference", async () => {
  for (const patch of [
    { walletId: input.requestKey },
    { periodStart: input.periodEnd },
    { periodEnd: input.periodStart },
    { officiallyIssued: true },
    { artifactArchived: "true" },
    { status: "AVAILABLE" },
    { kind: "OTHER" },
    { version: 2 },
    { publicReference: "../private" },
    { sourceSnapshotHash: "invalid" },
  ])
    await assert.rejects(requestWalletStatement(session, input, reply({ ...result, ...patch })));
  for (const payload of [null, [], "invalid"])
    await assert.rejects(requestWalletStatement(session, input, reply(payload)));
});

void test("an archived private PDF remains explicitly unofficial", async () => {
  const archived = await requestWalletStatement(
    session,
    input,
    reply({ ...result, artifactArchived: true }),
  );
  assert.equal(archived.artifactArchived, true);
  assert.equal(archived.officiallyIssued, false);
  assert.equal(archived.status, "GENERATING");
});

void test("HTTP failures never leak backend messages or count as confirmed documents", async () => {
  for (const status of [400, 401, 403, 409, 500]) {
    await assert.rejects(
      requestWalletStatement(session, input, reply({ message: "secret internal detail" }, status)),
      (error: Error) => {
        assert.ok(!error.message.includes("secret"));
        return true;
      },
    );
  }
  await assert.rejects(
    requestWalletStatement(session, input, () =>
      Promise.resolve(new Response("<html>proxy</html>")),
    ),
  );
});

void test("invalid destinations and requests fail before credentials are sent", async () => {
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls++;
    return Promise.resolve(new Response(JSON.stringify(result)));
  };
  for (const apiBaseUrl of [
    "http://remote.test",
    "https://user:pass@api.test",
    "https://api.test?token=secret",
    "file:///private",
  ]) {
    await assert.rejects(requestWalletStatement({ ...session, apiBaseUrl }, input, fetcher));
  }
  await assert.rejects(requestWalletStatement(session, { ...input, walletId: "bad" }, fetcher));
  assert.equal(calls, 0);
});

void test("new confirmations retain a validated document ID while older response contracts remain readable", async () => {
  const documentId = "33333333-3333-4333-8333-333333333333";
  assert.equal(
    (await requestWalletStatement(session, input, reply({ ...result, documentId }))).documentId,
    documentId,
  );
  assert.equal((await requestWalletStatement(session, input, reply(result))).documentId, undefined);
  for (const invalid of ["../other", "", 123, null]) {
    await assert.rejects(
      requestWalletStatement(session, input, reply({ ...result, documentId: invalid })),
    );
  }
});
