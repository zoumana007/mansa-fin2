import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = readFileSync(fileURLToPath(new URL("../src/screens/CardsScreen.tsx", import.meta.url)), "utf8");

test("cards empty experience names the missing verified issuer instead of a fake provider", () => {
  assert.equal(source.includes("émetteur vérifié"), true);
});
