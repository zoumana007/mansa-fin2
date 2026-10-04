import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("payment conversation API accepts encrypted envelopes but never a message body", async () => {
  const controller = await readFile(
    new URL("../src/payment-conversation/payment-conversation.controller.ts", import.meta.url),
    "utf8",
  );
  const service = await readFile(
    new URL("../src/payment-conversation/payment-conversation.service.ts", import.meta.url),
    "utf8",
  );

  assert.match(controller, /X25519_XSALSA20_POLY1305_V1/);
  assert.match(controller, /submitOpaqueMessage/);
  assert.match(service, /every active participant device/);
  assert.match(service, /expenseGroup: \{ select: \{ publicReference: true, name: true \} \}/);
  assert.match(service, /device: \{ sessions: \{ some: this\.activeSessionWhere\(\) \} \}/);
  assert.match(service, /isCurrentUser: key\.userId === authentication\.userId/);
  assert.match(service, /conversationEnvelopePageSize \+ 1/);
  assert.match(service, /nextCursor/);
  assert.doesNotMatch(controller, /\b(body|content|plaintext)\s*!?\s*:/i);
});
