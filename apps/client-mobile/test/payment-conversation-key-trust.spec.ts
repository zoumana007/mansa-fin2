import assert from "node:assert/strict";
import test from "node:test";

import {
  assessConversationKeyTrust,
  trustConversationKeys,
  type ConversationKeyTrustStore,
} from "../src/security/payment-conversation-key-trust";

function createStore(): ConversationKeyTrustStore {
  const values = new Map<string, string>();
  return {
    getItem: async (key) => Promise.resolve(values.get(key) ?? null),
    setItem: async (key, value) => {
      await Promise.resolve(values.set(key, value));
    },
  };
}

const keys = [{ keyId: "key-1", userId: "user-1", fingerprint: "a".repeat(64) }];

void test("conversation keys require acknowledgement on first use and rotation", async () => {
  const store = createStore();
  assert.equal(await assessConversationKeyTrust(store, "pcv_test", keys), "FIRST_USE");
  await trustConversationKeys(store, "pcv_test", keys);
  assert.equal(await assessConversationKeyTrust(store, "pcv_test", keys), "TRUSTED");
  const [firstKey] = keys;
  assert.ok(firstKey);
  assert.equal(
    await assessConversationKeyTrust(store, "pcv_test", [
      { ...firstKey, fingerprint: "b".repeat(64) },
    ]),
    "KEY_CHANGED",
  );
});
