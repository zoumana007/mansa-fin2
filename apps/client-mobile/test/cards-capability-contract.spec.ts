import assert from "node:assert/strict";
import test from "node:test";
import { CLIENT_CAPABILITY_KEYS } from "../src/api/capability-keys";

void test("cards uses a stable capability key", () => {
  assert.equal(CLIENT_CAPABILITY_KEYS.cards, "cards");
});
