import assert from "node:assert/strict";
import test from "node:test";

import { PaymentConversationService } from "../src/payment-conversation/payment-conversation.service.js";

void test("conversation key registration only accepts canonical X25519 public material", () => {
  const service = new PaymentConversationService({} as never);
  const parser = service as unknown as {
    parseX25519PublicKey: (value: string) => Buffer;
  };
  const validPublicKey = Buffer.alloc(32, 7).toString("base64url");

  assert.equal(parser.parseX25519PublicKey(validPublicKey).length, 32);
  assert.throws(() => parser.parseX25519PublicKey("not-a-public-key"));
  assert.throws(() => parser.parseX25519PublicKey(Buffer.alloc(31).toString("base64url")));
});
