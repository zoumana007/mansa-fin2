import assert from "node:assert/strict";
import test from "node:test";
import {
  createWalletStatementRequestFlow,
  type StatementIntentStore,
} from "../src/services/wallet-statement-request-flow";
import type { requestWalletStatement, WalletStatementRequest } from "../src/api/wallet-statements";

const session = {
  apiBaseUrl: "https://api.test",
  accessToken: "never-store-token",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};
const period = { periodStart: "2026-01-01T00:00:00.000Z", periodEnd: "2026-02-01T00:00:00.000Z" };
const newKey = () => "22222222-2222-4222-8222-222222222222";
const result = {
  publicReference: `fnd_${"a".repeat(40)}`,
  sourceSnapshotHash: "b".repeat(64),
  status: "GENERATING" as const,
  officiallyIssued: false as const,
  artifactArchived: false as const,
};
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

void test("explicit reconciliation replays the durable intent after restart without a new key", async () => {
  const { store, raw } = memory();
  let original: WalletStatementRequest | undefined;
  await assert.rejects(
    createWalletStatementRequestFlow(session, store, newKey, (_session, intent) => {
      original = intent;
      return Promise.reject(new Error("connection lost after commit"));
    }).submit(period),
  );
  let calls = 0;
  const restarted = createWalletStatementRequestFlow(
    session,
    store,
    () => {
      throw new Error("must not allocate a key");
    },
    (_session, intent) => {
      calls++;
      assert.deepEqual(intent, original);
      return Promise.resolve(result);
    },
  );
  assert.deepEqual(await restarted.reconcile(), result);
  assert.ok(raw());
  assert.deepEqual(await restarted.reconcile(), result);
  assert.equal(calls, 1);
  await restarted.acknowledge(result.publicReference);
  assert.equal(await restarted.reconcile(), null);
  assert.equal(calls, 1);
});

void test("reconciliation retains conflicts and failed confirmation writes without discarding intent", async () => {
  const { store, raw } = memory();
  await assert.rejects(
    createWalletStatementRequestFlow(session, store, newKey, () =>
      Promise.reject(new Error("timeout")),
    ).submit(period),
  );
  const saved = raw();
  const conflict = createWalletStatementRequestFlow(session, store, newKey, () =>
    Promise.reject(new Error("409")),
  );
  await assert.rejects(conflict.reconcile(), /409/);
  assert.equal(raw(), saved);
  await assert.rejects(conflict.acknowledge(result.publicReference));
  const failing = createWalletStatementRequestFlow(
    session,
    {
      ...store,
      write: () => Promise.reject(new Error("disk full")),
    },
    newKey,
    () => Promise.resolve(result),
  );
  await assert.rejects(failing.reconcile(), /disk full/);
  assert.equal(raw(), saved);
  assert.deepEqual(await conflict.restore(), { period, confirmed: null });
});

void test("reconciliation rejects corrupt records and does nothing when no request exists", async () => {
  const { store, raw } = memory();
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    () => {
      throw new Error("no new key");
    },
    () => {
      throw new Error("no network");
    },
  );
  assert.equal(await flow.reconcile(), null);
  await store.write("corrupted record");
  await assert.rejects(flow.reconcile(), /invalide/);
  assert.equal(raw(), "corrupted record");
});

void test("restoration holds the shared lock while storage is read and releases it on failure", async () => {
  let release: ((value: string | null) => void) | undefined;
  const { store } = memory();
  const lock = { busy: false };
  const flow = createWalletStatementRequestFlow(
    session,
    {
      ...store,
      read: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    },
    newKey,
    undefined,
    lock,
  );
  const pending = flow.restore();
  assert.equal(lock.busy, true);
  await assert.rejects(flow.submit(period), /déjà en cours/);
  await assert.rejects(flow.reconcile(), /déjà en cours/);
  await assert.rejects(flow.restore(), /déjà en cours/);
  await assert.rejects(flow.acknowledge(result.publicReference), /déjà en cours/);
  await assert.rejects(flow.archive(result.publicReference), /déjà en cours/);
  assert.ok(release);
  release("corrupted");
  await assert.rejects(pending, /invalide/);
  assert.equal(lock.busy, false);
});

void test("an archived private confirmation survives restart without becoming official", async () => {
  const { store } = memory();
  const archived = { ...result, artifactArchived: true };
  const flow = createWalletStatementRequestFlow(session, store, newKey, () =>
    Promise.resolve(archived),
  );
  await flow.submit(period);
  const restored = await createWalletStatementRequestFlow(session, store, newKey).restore();
  assert.ok(restored?.confirmed);
  assert.equal(restored.confirmed.artifactArchived, true);
  assert.equal(restored.confirmed.officiallyIssued, false);
});

void test("intent is persisted before POST, uncertain failure survives restart without a new key", async () => {
  const { store, raw } = memory();
  const intents: WalletStatementRequest[] = [];
  const send: typeof requestWalletStatement = (_session, intent) => {
    assert.ok(raw()?.includes(intent.requestKey));
    assert.ok(!raw()?.includes(session.accessToken));
    intents.push(intent);
    return intents.length === 1 ? Promise.reject(new Error("timeout")) : Promise.resolve(result);
  };
  const first = createWalletStatementRequestFlow(session, store, newKey, send);
  await assert.rejects(first.submit(period));
  assert.deepEqual(await first.restore(), { period, confirmed: null });
  await assert.rejects(first.acknowledge(result.publicReference));
  const restarted = createWalletStatementRequestFlow(
    { ...session, accessToken: "refreshed" },
    store,
    () => {
      throw new Error("must reuse saved key");
    },
    send,
  );
  assert.deepEqual(await restarted.submit(period), result);
  assert.deepEqual(await restarted.restore(), { period, confirmed: result });
  assert.deepEqual(intents[0], intents[1]);
  assert.deepEqual(await restarted.submit(period), result);
  assert.equal(intents.length, 2);
  await restarted.acknowledge(result.publicReference);
  assert.equal(raw(), null);
  assert.equal(await restarted.restore(), null);
});

void test("storage failure prevents POST and corrupt/cross-account records are never overwritten", async () => {
  let calls = 0;
  const send: typeof requestWalletStatement = () => {
    calls++;
    return Promise.resolve(result);
  };
  const failing: StatementIntentStore = {
    read: () => Promise.resolve(null),
    write: () => Promise.reject(new Error("locked")),
    remove: () => Promise.resolve(),
  };
  await assert.rejects(
    createWalletStatementRequestFlow(session, failing, newKey, send).submit(period),
  );
  const { store, raw } = memory();
  for (const value of [
    "invalid JSON",
    "null",
    JSON.stringify({
      version: 1,
      apiBaseUrl: "https://other.test",
      intent: { walletId: session.payerWalletId },
    }),
  ]) {
    await store.write(value);
    await assert.rejects(
      createWalletStatementRequestFlow(session, store, newKey, send).submit(period),
    );
    assert.equal(raw(), value);
  }
  assert.equal(calls, 0);
});

void test("a changed period cannot silently replace pending or confirmed intent", async () => {
  const { store } = memory();
  const flow = createWalletStatementRequestFlow(session, store, newKey, () =>
    Promise.resolve(result),
  );
  await flow.submit(period);
  await assert.rejects(flow.submit({ ...period, periodEnd: "2026-03-01T00:00:00.000Z" }));
  await assert.rejects(flow.acknowledge(`fnd_${"c".repeat(40)}`));
});

void test("failed confirmation write keeps the original recoverable request", async () => {
  const { store } = memory();
  let writes = 0;
  const flaky = {
    ...store,
    write: (value: string) =>
      ++writes === 2 ? Promise.reject(new Error("disk full")) : store.write(value),
  };
  const intents: WalletStatementRequest[] = [];
  const send: typeof requestWalletStatement = (_session, intent) => {
    intents.push(intent);
    return Promise.resolve(result);
  };
  await assert.rejects(
    createWalletStatementRequestFlow(session, flaky, newKey, send).submit(period),
  );
  await createWalletStatementRequestFlow(session, store, newKey, send).submit(period);
  assert.deepEqual(intents[0], intents[1]);
});

void test("shared lock prevents double submission across two native flow instances", async () => {
  const { store } = memory();
  const lock = { busy: false };
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const send: typeof requestWalletStatement = async () => {
    await blocked;
    return result;
  };
  const first = createWalletStatementRequestFlow(session, store, newKey, send, lock);
  const second = createWalletStatementRequestFlow(session, store, newKey, send, lock);
  const pending = first.submit(period);
  await assert.rejects(second.submit(period), /déjà en cours/);
  await assert.rejects(second.acknowledge(result.publicReference), /déjà en cours/);
  release();
  await pending;
  assert.equal(lock.busy, false);
});

void test("stored confirmations are scoped and parsed as untrusted data", async () => {
  const { store, raw } = memory();
  await createWalletStatementRequestFlow(session, store, newKey, () =>
    Promise.resolve(result),
  ).submit(period);
  const original = raw();
  assert.ok(original !== null);
  for (const changedSession of [
    { ...session, apiBaseUrl: "https://other.test" },
    { ...session, payerWalletId: "33333333-3333-4333-8333-333333333333" },
  ]) {
    await assert.rejects(
      createWalletStatementRequestFlow(changedSession, store, newKey).submit(period),
    );
    assert.equal(raw(), original);
  }
  for (const confirmed of [
    undefined,
    {},
    { ...result, officiallyIssued: true },
    { ...result, publicReference: "../private" },
  ]) {
    const saved = {
      version: 1,
      apiBaseUrl: session.apiBaseUrl,
      intent: { ...period, walletId: session.payerWalletId, requestKey: newKey() },
      confirmed,
    };
    await store.write(JSON.stringify(saved));
    await assert.rejects(createWalletStatementRequestFlow(session, store, newKey).submit(period));
    assert.equal(raw(), JSON.stringify(saved));
  }
});

void test("document identity survives recovery without a new capture or loss of older confirmations", async () => {
  const { store } = memory();
  const confirmed = { ...result, documentId: "33333333-3333-4333-8333-333333333333" };
  await createWalletStatementRequestFlow(session, store, newKey, () =>
    Promise.resolve(confirmed),
  ).submit(period);
  const restored = await createWalletStatementRequestFlow(session, store, newKey).restore();
  assert.deepEqual(restored?.confirmed, confirmed);
  const raw = await store.read();
  assert.ok(raw !== null);
  await store.write(raw.replace(confirmed.documentId, "../outside"));
  await assert.rejects(createWalletStatementRequestFlow(session, store, newKey).restore());
});
