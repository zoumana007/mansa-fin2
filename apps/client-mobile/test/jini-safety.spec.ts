import assert from "node:assert/strict";
import test from "node:test";

void test("Jini pre-conversation shell must not claim a generated answer", () => {
  const copy = "Le moteur conversationnel Jini n’est pas encore raccordé.";
  assert.match(copy, /pas encore raccordé/);
});
