import assert from "node:assert/strict";
import test from "node:test";
import { createPendingTransferStore } from "../src/api/pending-transfer-store";

const command = {
  senderWalletId: "wallet",
  recipientHandle: "recipient",
  amount: "500",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "sandbox",
  idempotencyKey: "original",
  expectedTotalDebit: "550",
};

function setup(beforeDelete?: () => void) {
  const records = new Map<string, string>();
  const store = createPendingTransferStore({
    getItemAsync: (key) => Promise.resolve(records.get(key) ?? null),
    setItemAsync: (key, value) => Promise.resolve(void records.set(key, value)),
    deleteItemAsync: (key) =>
      Promise.resolve().then(() => {
        beforeDelete?.();
        records.delete(key);
      }),
  });
  return { records, store };
}

void test("failed local closure retains the original transfer and a later cleanup is safe", async () => {
  let blocked = true;
  const { store } = setup(() => {
    if (blocked) throw new Error("storage locked");
  });
  await store.save("server-a", "wallet", command);
  await assert.rejects(store.clear("server-a", command, false), /storage locked/);
  assert.deepEqual(await store.load("server-a", "wallet"), { command, legacy: false });
  await assert.rejects(store.save("server-a", "wallet", { ...command, idempotencyKey: "new" }));
  blocked = false;
  await store.clear("server-a", command, false);
  assert.equal(await store.load("server-a", "wallet"), null);
});

void test("pending transfers are isolated and concurrent writes cannot replace a confirmation", async () => {
  const { store } = setup();
  const results = await Promise.allSettled([
    store.save("server-a", "wallet", command),
    store.save("server-a", "wallet", { ...command, idempotencyKey: "other" }),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.deepEqual(await store.load("server-a", "wallet"), { command, legacy: false });
  assert.equal(await store.load("server-b", "wallet"), null);
  await store.clear("server-a", { ...command, idempotencyKey: "other" }, false);
  assert.ok(await store.load("server-a", "wallet"));
  await store.clear("server-a", command, false);
  assert.equal(await store.load("server-a", "wallet"), null);
});

void test("legacy transfers remain identifiable without being migrated or overwritten", async () => {
  const { records, store } = setup();
  records.set("mansa.client.pending-transfer.v1", JSON.stringify(command));
  assert.deepEqual(await store.load("server-a", "wallet"), { command, legacy: true });
  assert.equal(await store.load("other-wallet-scope", "other-wallet"), null);
  await assert.rejects(store.save("server-a", "wallet", command));
  assert.equal(records.has("server-a"), false);
  await store.clear("server-a", command, false);
  assert.ok(records.has("mansa.client.pending-transfer.v1"));
  await store.clear("server-a", command, true);
  assert.equal(records.has("mansa.client.pending-transfer.v1"), false);
});

void test("corrupted records fail closed and are not overwritten", async () => {
  const { records, store } = setup();
  records.set("server-a", "invalid");
  await assert.rejects(store.load("server-a", "wallet"));
  await assert.rejects(store.save("server-a", "wallet", command));
  assert.equal(records.get("server-a"), "invalid");
});
