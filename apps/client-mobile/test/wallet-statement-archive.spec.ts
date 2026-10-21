import assert from "node:assert/strict";
import test from "node:test";
import {
  archiveWalletStatement,
  isPrivateWalletPdfTemplate,
} from "../src/api/wallet-statement-archive";
import type { RequestedWalletStatement } from "../src/api/wallet-statements";
import {
  createWalletStatementRequestFlow,
  type StatementIntentStore,
} from "../src/services/wallet-statement-request-flow";

const session = {
  apiBaseUrl: "https://api.test/",
  accessToken: "private-test-token",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};
const confirmed = {
  documentId: "22222222-2222-4222-8222-222222222222",
  publicReference: `fnd_${"a".repeat(40)}`,
  sourceSnapshotHash: "b".repeat(64),
  status: "GENERATING" as const,
  officiallyIssued: false as const,
  artifactArchived: false,
};
const payload = {
  documentId: confirmed.documentId,
  publicReference: confirmed.publicReference,
  versionNumber: 1,
  templateVersion: "wallet-private-pdf-v2",
  contentHash: "c".repeat(64),
  byteSize: 123,
  status: "GENERATING",
  officiallyIssued: false,
  artifactArchived: true,
};
const period = { periodStart: "2026-01-01T00:00:00.000Z", periodEnd: "2026-02-01T00:00:00.000Z" };
const key = () => "33333333-3333-4333-8333-333333333333";
const reply =
  (value: unknown, status = 200): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(value), { status }));

void test("refined PDF v5 archive keeps the identity checks and rejects future unrecognized models", async () => {
  const refined = { ...payload, templateVersion: "wallet-private-refined-pdf-v5" };
  assert.equal(isPrivateWalletPdfTemplate(refined.templateVersion), true);
  assert.deepEqual(await archiveWalletStatement(session, confirmed, reply(refined)), {
    ...confirmed,
    artifactArchived: true,
  });
  for (const change of [
    { templateVersion: "wallet-private-refined-pdf-v6" },
    { contentHash: "invalid" },
    { officiallyIssued: true },
  ])
    await assert.rejects(
      archiveWalletStatement(session, confirmed, reply({ ...refined, ...change })),
    );
});

void test("calendar PDF v3 is accepted with the same identity checks, but unknown models and issuance are rejected", async () => {
  const calendar = { ...payload, templateVersion: "wallet-private-calendar-pdf-v3" };
  assert.equal(isPrivateWalletPdfTemplate(calendar.templateVersion), true);
  assert.equal(isPrivateWalletPdfTemplate(payload.templateVersion), true);
  assert.equal(isPrivateWalletPdfTemplate("wallet-pdf-v1"), false);
  assert.deepEqual(await archiveWalletStatement(session, confirmed, reply(calendar)), {
    ...confirmed,
    artifactArchived: true,
  });
  for (const change of [
    { templateVersion: "unknown-v4" },
    { officiallyIssued: true },
    { publicReference: `fnd_${"d".repeat(40)}` },
  ])
    await assert.rejects(
      archiveWalletStatement(session, confirmed, reply({ ...calendar, ...change })),
    );
});

void test("portrait PDF v4 preserves archive identity and rejects unknown presentations", async () => {
  const portrait = { ...payload, templateVersion: "wallet-private-portrait-pdf-v4" };
  assert.equal(isPrivateWalletPdfTemplate(portrait.templateVersion), true);
  assert.deepEqual(await archiveWalletStatement(session, confirmed, reply(portrait)), {
    ...confirmed,
    artifactArchived: true,
  });
  await assert.rejects(
    archiveWalletStatement(
      session,
      confirmed,
      reply({ ...portrait, templateVersion: "wallet-private-portrait-pdf-v5" }),
    ),
  );
});

void test("archive POST authenticates and binds the existing reference without sending a financial snapshot", async () => {
  const result = await archiveWalletStatement(session, confirmed, (url, init) => {
    assert.equal(
      url,
      `https://api.test/v1/financial-documents/me/wallet-statements/${confirmed.publicReference}/archive`,
    );
    assert.ok(init);
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("authorization"), `Bearer ${session.accessToken}`);
    assert.equal(init.body, "{}");
    assert.ok(init.signal instanceof AbortSignal);
    return Promise.resolve(
      new Response(
        JSON.stringify({ ...payload, artifactStorageKey: "private-key", lines: ["secret"] }),
      ),
    );
  });
  assert.deepEqual(result, { ...confirmed, artifactArchived: true });
  assert.notEqual(result.sourceSnapshotHash, payload.contentHash);
});
void test("older confirmations can acquire their validated document ID during explicit archival", async () => {
  const older = {
    publicReference: confirmed.publicReference,
    sourceSnapshotHash: confirmed.sourceSnapshotHash,
    status: confirmed.status,
    officiallyIssued: confirmed.officiallyIssued,
    artifactArchived: false,
  };
  const result = await archiveWalletStatement(session, older, reply(payload));
  assert.equal(result.documentId, confirmed.documentId);
});
void test("wrong document, issuance, template, hash or size cannot be accepted as archival success", async () => {
  for (const patch of [
    { documentId: session.payerWalletId },
    { documentId: "../other" },
    { publicReference: `fnd_${"d".repeat(40)}` },
    { versionNumber: 2 },
    { templateVersion: "wallet-pdf-v1" },
    { status: "AVAILABLE" },
    { officiallyIssued: true },
    { artifactArchived: false },
    { contentHash: "invalid" },
    { byteSize: 5 },
    { byteSize: 33554433 },
    { byteSize: 12.5 },
    { byteSize: "123" },
  ]) {
    await assert.rejects(
      archiveWalletStatement(session, confirmed, reply({ ...payload, ...patch })),
    );
  }
  for (const invalid of [null, [], "invalid"])
    await assert.rejects(archiveWalletStatement(session, confirmed, reply(invalid)));
  await assert.rejects(
    archiveWalletStatement(session, confirmed, () => Promise.resolve(new Response("not JSON"))),
  );
});
void test("unsafe destinations and malformed confirmations fail before any authenticated request", async () => {
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls++;
    return Promise.resolve(new Response(JSON.stringify(payload)));
  };
  for (const apiBaseUrl of [
    "http://remote.test",
    "https://user:pass@api.test",
    "https://api.test?token=x",
    "file:///private",
  ])
    await assert.rejects(archiveWalletStatement({ ...session, apiBaseUrl }, confirmed, fetcher));
  for (const patch of [
    { publicReference: "../private" },
    { sourceSnapshotHash: "bad" },
    { documentId: "invalid" },
  ])
    await assert.rejects(archiveWalletStatement(session, { ...confirmed, ...patch }, fetcher));
  assert.equal(calls, 0);
});
void test("backend failures are localized without disclosing provider keys or internal messages", async () => {
  for (const status of [400, 401, 403, 404, 409, 500, 503])
    await assert.rejects(
      archiveWalletStatement(session, confirmed, reply({ message: "secret-bucket-key" }, status)),
      (error: Error) => !error.message.includes("secret-bucket-key"),
    );
});
void test("timeouts cover both missing response and stalled JSON body and do not claim cancellation", async () => {
  for (const fetcher of [
    (() =>
      new Promise<Response>(() => {
        /* Simulate a transport ignoring abort. */
      })) as typeof fetch,
    (() =>
      Promise.resolve({
        ok: true,
        json: () =>
          new Promise<unknown>(() => {
            /* Simulate a stalled response body. */
          }),
      } as Response)) as typeof fetch,
  ]) {
    await assert.rejects(archiveWalletStatement(session, confirmed, fetcher, 10), {
      name: "DocumentRequestTimeoutError",
    });
  }
});

function memory() {
  let raw: string | null = null;
  const store: StatementIntentStore = {
    read: () => Promise.resolve(raw),
    write: (value) => {
      raw = value;
      return Promise.resolve();
    },
    remove: () => {
      raw = null;
      return Promise.resolve();
    },
  };
  return { store, raw: () => raw };
}
void test("explicit archival persists confirmation, preserves identity and restores without any background POST", async () => {
  const { store, raw } = memory();
  let calls = 0;
  const archive: typeof archiveWalletStatement = (_session, input) => {
    calls++;
    return Promise.resolve({ ...input, artifactArchived: true });
  };
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    key,
    () => Promise.resolve(confirmed),
    { busy: false },
    archive,
  );
  await flow.submit(period);
  await flow.restore();
  assert.equal(calls, 0);
  assert.deepEqual(await flow.archive(confirmed.publicReference), {
    ...confirmed,
    artifactArchived: true,
  });
  const restored = await createWalletStatementRequestFlow(session, store, key).restore();
  assert.ok(restored?.confirmed);
  assert.equal(restored.confirmed.artifactArchived, true);
  assert.equal(restored.confirmed.sourceSnapshotHash, confirmed.sourceSnapshotHash);
  assert.equal(calls, 1);
  assert.ok(!raw()?.includes(session.accessToken));
});
void test("uncertain archival retries the same confirmed document without generating a new statement key", async () => {
  const { store } = memory();
  let calls = 0;
  const references: string[] = [];
  const archive: typeof archiveWalletStatement = (_session, input) => {
    references.push(input.publicReference);
    return ++calls === 1
      ? Promise.reject(new Error("uncertain network timeout"))
      : Promise.resolve({ ...input, artifactArchived: true });
  };
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    key,
    () => Promise.resolve(confirmed),
    { busy: false },
    archive,
  );
  await flow.submit(period);
  await assert.rejects(flow.archive(confirmed.publicReference));
  const restarted = createWalletStatementRequestFlow(
    { ...session, accessToken: "refreshed" },
    store,
    () => {
      throw new Error("Must reuse confirmed document");
    },
    undefined,
    { busy: false },
    archive,
  );
  assert.equal((await restarted.restore())?.confirmed?.artifactArchived, false);
  assert.equal((await restarted.archive(confirmed.publicReference)).artifactArchived, true);
  assert.deepEqual(references, [confirmed.publicReference, confirmed.publicReference]);
});
void test("unconfirmed, corrupt, foreign or wrong-reference records cannot start archival", async () => {
  const { store, raw } = memory();
  let calls = 0;
  const archive: typeof archiveWalletStatement = (_session, input) => {
    calls++;
    return Promise.resolve({ ...input, artifactArchived: true });
  };
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    key,
    () => Promise.reject(new Error("uncertain")),
    { busy: false },
    archive,
  );
  await assert.rejects(flow.archive(confirmed.publicReference));
  await assert.rejects(flow.submit(period));
  await assert.rejects(flow.archive(confirmed.publicReference));
  await createWalletStatementRequestFlow(session, store, key, () =>
    Promise.resolve(confirmed),
  ).submit(period);
  await assert.rejects(flow.archive(`fnd_${"d".repeat(40)}`));
  await assert.rejects(
    createWalletStatementRequestFlow(
      { ...session, payerWalletId: confirmed.documentId },
      store,
      key,
      undefined,
      { busy: false },
      archive,
    ).archive(confirmed.publicReference),
  );
  await store.write("corrupt");
  await assert.rejects(flow.archive(confirmed.publicReference));
  assert.equal(raw(), "corrupt");
  assert.equal(calls, 0);
});
void test("failed local persistence preserves the original confirmation for an idempotent archival retry", async () => {
  const { store } = memory();
  await createWalletStatementRequestFlow(session, store, key, () =>
    Promise.resolve(confirmed),
  ).submit(period);
  const original = await store.read();
  const archive: typeof archiveWalletStatement = (_session, input) =>
    Promise.resolve({ ...input, artifactArchived: true });
  const broken = { ...store, write: () => Promise.reject(new Error("disk full")) };
  await assert.rejects(
    createWalletStatementRequestFlow(
      session,
      broken,
      key,
      undefined,
      { busy: false },
      archive,
    ).archive(confirmed.publicReference),
  );
  assert.equal(await store.read(), original);
  assert.equal(
    (
      await createWalletStatementRequestFlow(
        session,
        store,
        key,
        undefined,
        { busy: false },
        archive,
      ).archive(confirmed.publicReference)
    ).artifactArchived,
    true,
  );
});
void test("shared lock excludes creation, acknowledgement and another archival until persistence completes", async () => {
  const { store } = memory();
  const lock = { busy: false };
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const archive: typeof archiveWalletStatement = async (_session, input) => {
    await gate;
    return { ...input, artifactArchived: true };
  };
  const first = createWalletStatementRequestFlow(
    session,
    store,
    key,
    () => Promise.resolve(confirmed),
    lock,
    archive,
  );
  const second = createWalletStatementRequestFlow(session, store, key, undefined, lock, archive);
  await first.submit(period);
  const pending = first.archive(confirmed.publicReference);
  await assert.rejects(second.submit(period), /déjà en cours/);
  await assert.rejects(second.archive(confirmed.publicReference), /déjà en cours/);
  await assert.rejects(second.acknowledge(confirmed.publicReference), /déjà en cours/);
  release();
  await pending;
  assert.equal(lock.busy, false);
});

void test("invalid archival confirmations never replace the saved identity or lifecycle", async () => {
  for (const patch of [
    { documentId: session.payerWalletId },
    { sourceSnapshotHash: "e".repeat(64) },
    { status: "AVAILABLE" },
    { officiallyIssued: true },
    { artifactArchived: false },
  ]) {
    const { store } = memory();
    await createWalletStatementRequestFlow(session, store, key, () =>
      Promise.resolve(confirmed),
    ).submit(period);
    const original = await store.read();
    const untrusted: unknown = { ...confirmed, artifactArchived: true, ...patch };
    const archive: typeof archiveWalletStatement = () =>
      Promise.resolve(untrusted as RequestedWalletStatement);
    const lock = { busy: false };
    await assert.rejects(
      createWalletStatementRequestFlow(session, store, key, undefined, lock, archive).archive(
        confirmed.publicReference,
      ),
    );
    assert.equal(await store.read(), original);
    assert.equal(lock.busy, false);
  }
});

void test("archival persistence projects only safe metadata and rechecks even an archived confirmation", async () => {
  const { store, raw } = memory();
  let calls = 0;
  const archive: typeof archiveWalletStatement = () => {
    calls++;
    return Promise.resolve({
      ...confirmed,
      artifactArchived: true,
      artifactStorageKey: "private-storage-key",
      lines: ["private-movement"],
    });
  };
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    key,
    () => Promise.resolve(confirmed),
    { busy: false },
    archive,
  );
  await flow.submit(period);
  const result = await flow.archive(confirmed.publicReference);
  assert.deepEqual(result, { ...confirmed, artifactArchived: true });
  await flow.archive(confirmed.publicReference);
  assert.equal(calls, 2);
  assert.ok(!raw()?.includes("private-storage-key"));
  assert.ok(!raw()?.includes("private-movement"));
});
