import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = readFileSync(
  fileURLToPath(new URL("../src/cards/cards-runtime.ts", import.meta.url)),
  "utf8",
);

void test("cards backend contract never models full PAN CVV or PIN fields", () => {
  assert.equal(/\bpan\b/i.test(source), false);
  assert.equal(/\bcvv\b/i.test(source), false);
  assert.equal(/\bpin\b/i.test(source), false);
  assert.equal(source.includes("last4"), true);
});
