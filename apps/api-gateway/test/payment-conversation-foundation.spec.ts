import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("payment conversations persist only encrypted message envelopes", async () => {
  const schema = await readFile(
    new URL("../../../database/prisma/schema.prisma", import.meta.url),
    "utf8",
  );
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20261120000000_add_payment_conversation_foundation/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );

  assert.match(schema, /model PaymentConversation \{/);
  assert.match(schema, /model PaymentConversationParticipant \{/);
  assert.match(schema, /model PaymentConversationDeviceKey \{/);
  assert.match(schema, /model PaymentConversationMessageEnvelope \{/);
  assert.match(schema, /ciphertext\s+String/);
  assert.match(schema, /publicKey\s+String/);
  const messageModel = /model PaymentConversationMessage \{([\s\S]*?)\n\}/.exec(
    schema,
  )?.[1];
  assert.ok(messageModel, "PaymentConversationMessage model must exist");
  assert.doesNotMatch(messageModel, /^\s*(body|content|plaintext)\s+String/m);
  assert.match(migration, /CREATE TABLE "payment_conversation_message_envelopes"/);
  assert.doesNotMatch(migration, /\b(body|content|plaintext)\b/i);
});
