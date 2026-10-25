import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createSavingsMovementFlow } from "../src/services/savings-movement-flow";
const walletId = "11111111-1111-4111-8111-111111111111";
const vaultId = "22222222-2222-4222-8222-222222222222";
const key = "33333333-3333-4333-8333-333333333333";
const id = "44444444-4444-4444-8444-444444444444";
const session = {
  apiBaseUrl: "https://api.test",
  payerWalletId: walletId,
  accessToken: "never-persist-this-token",
};
const intent = {
  vaultId,
  walletId,
  amount: "9007199254740993",
  currencyCode: "XOF",
  direction: "fund" as const,
};
const result = { id, status: "POSTED" };
function memory() {
  let raw: string | null = null;
  return {
    raw: () => raw,
    inject: (value: string) => {
      raw = value;
    },
    store: {
      read: () => Promise.resolve(raw),
      write: (value: string) => {
        raw = value;
        return Promise.resolve();
      },
      remove: () => {
        raw = null;
        return Promise.resolve();
      },
    },
  };
}
void test("savings persists before sending and restores an uncertain intent without transmitting", async () => {
  const m = memory();
  let submitted: unknown;
  const first = createSavingsMovementFlow(
    session,
    m.store,
    () => key,
    (request) => {
      assert.ok(m.raw());
      submitted = structuredClone(request);
      return Promise.reject(Error("lost after commit"));
    },
  );
  await assert.rejects(first.submit(intent));
  assert.ok(!m.raw()?.includes(session.accessToken));
  let sends = 0;
  const restarted = createSavingsMovementFlow(
    session,
    m.store,
    () => {
      throw Error("no new key");
    },
    (request) => {
      sends++;
      assert.deepEqual(request, submitted);
      return Promise.resolve(result);
    },
  );
  assert.equal((await restarted.restore())?.confirmed, null);
  assert.equal(sends, 0);
  assert.deepEqual((await restarted.reconcile())?.confirmed, result);
  assert.deepEqual((await restarted.reconcile())?.confirmed, result);
  assert.equal(sends, 1);
  await restarted.acknowledge(id);
  assert.equal(await restarted.restore(), null);
});
void test("a failed persistence prevents the network call; an unknown request cannot be overwritten or cleared", async () => {
  const m = memory();
  let sends = 0;
  const failed = createSavingsMovementFlow(
    session,
    { ...m.store, write: () => Promise.reject(Error("storage")) },
    () => key,
    () => {
      sends++;
      return Promise.resolve(result);
    },
  );
  await assert.rejects(failed.submit(intent));
  assert.equal(sends, 0);
  const flow = createSavingsMovementFlow(
    session,
    m.store,
    () => key,
    () => Promise.reject(Error("network")),
  );
  await assert.rejects(flow.submit(intent));
  const before = m.raw();
  await assert.rejects(flow.submit({ ...intent, amount: "2" }));
  await assert.rejects(flow.acknowledge(id));
  assert.equal(m.raw(), before);
});
void test("failed confirmation persistence retains the original key for a safe explicit replay", async () => {
  const m = memory();
  let writes = 0;
  const flow = createSavingsMovementFlow(
    session,
    {
      ...m.store,
      write: (value) => {
        if (++writes === 2) return Promise.reject(Error("confirmation storage"));
        return m.store.write(value);
      },
    },
    () => key,
    () => Promise.resolve(result),
  );
  await assert.rejects(flow.submit(intent));
  assert.equal((await flow.restore())?.confirmed, null);
  const restored = createSavingsMovementFlow(
    session,
    m.store,
    () => {
      throw Error("new key");
    },
    (request) => {
      assert.equal(request.idempotencyKey, `savings-${key}`);
      return Promise.resolve(result);
    },
  );
  assert.deepEqual((await restored.reconcile())?.confirmed, result);
});
void test("foreign scope and corrupt records fail closed without silent replacement", async () => {
  const m = memory();
  const valid = {
    version: 1,
    apiBaseUrl: session.apiBaseUrl,
    intent: { ...intent, idempotencyKey: `savings-${key}` },
    confirmed: null,
  };
  for (const bad of [
    "{",
    JSON.stringify({ ...valid, apiBaseUrl: "https://other.test" }),
    JSON.stringify({ ...valid, intent: { ...valid.intent, walletId: vaultId } }),
    JSON.stringify({ ...valid, intent: { ...valid.intent, amount: "1.5" } }),
    JSON.stringify({ ...valid, confirmed: { id, status: "PENDING" } }),
  ]) {
    m.inject(bad);
    const flow = createSavingsMovementFlow(session, m.store, () => key);
    await assert.rejects(flow.restore());
    await assert.rejects(flow.submit(intent));
    assert.equal(m.raw(), bad);
  }
});
void test("shared account locks prevent two mounted flows from sending together", async () => {
  const m = memory();
  const lock = { busy: false };
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  let sends = 0;
  const send = async () => {
    sends++;
    await wait;
    return result;
  };
  const first = createSavingsMovementFlow(session, m.store, () => key, send, lock);
  const second = createSavingsMovementFlow(session, m.store, () => key, send, lock);
  const running = first.submit(intent);
  await assert.rejects(second.submit(intent), /déjà/);
  release();
  await running;
  assert.equal(sends, 1);
});
void test("unposted or malformed financial responses cannot become durable confirmations", async () => {
  for (const response of [{ id, status: "PREPARED" }, {}, { id: "wrong-id", status: "POSTED" }]) {
    const m = memory();
    const flow = createSavingsMovementFlow(
      session,
      m.store,
      () => key,
      () => Promise.resolve(response),
    );
    await assert.rejects(flow.submit(intent));
    assert.equal((await flow.restore())?.confirmed, null);
  }
});
void test("native storage is account-scoped and UI offers explicit recovery/closure without a new layout", async () => {
  const native = await readFile(
    new URL("../src/services/savings-movement.ts", import.meta.url),
    "utf8",
  );
  const screen = await readFile(
    new URL("../src/screens/SavingsVaultsScreen.tsx", import.meta.url),
    "utf8",
  );
  const sheet = await readFile(
    new URL("../src/components/SavingsVaultDetailsSheet.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(
    native.includes("SHA256, scope") &&
      native.includes("session.payerWalletId") &&
      native.includes("SecureStore.setItemAsync"),
  );
  assert.ok(!native.includes("session.accessToken"));
  assert.ok(
    screen.includes("Reprendre la même demande") &&
      screen.includes("flow.reconcile()") &&
      screen.includes("flow.acknowledge("),
  );
  assert.ok(screen.includes("!movementReady || pendingMovement !== null"));
  assert.ok(
    sheet.includes("Confirmer l’archivage définitif") &&
      sheet.includes('updateClientSavingsVaultStatus(session, vault.id, "ARCHIVED")'),
  );
});
