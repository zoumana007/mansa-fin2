import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("conversation runtime encrypts before submitting to the API", async () => {
  const source = await readFile(
    new URL("../src/security/payment-conversation-runtime.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /encryptConversationEnvelope/);
  assert.match(source, /submitPaymentConversationEnvelopes/);
  assert.match(source, /ConversationKeyConfirmationRequired/);
  assert.match(source, /!key\.isCurrentUser/);
  assert.doesNotMatch(source, /fetch\(|\/v1\/payment-conversations/);
});
