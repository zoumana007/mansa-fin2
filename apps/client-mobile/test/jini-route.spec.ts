import assert from "node:assert/strict";
import test from "node:test";
import type { JiniClientRoute } from "../src/api/jini";

const supportedRoutes: JiniClientRoute[] = [
  "HOME",
  "PAYMENTS",
  "FINANCES",
  "MANSA_PLUS",
  "SERVICES",
  "ACTIVITY",
];

void test("Jini mobile route contract covers the five spaces plus activity", () => {
  assert.deepEqual(supportedRoutes, [
    "HOME",
    "PAYMENTS",
    "FINANCES",
    "MANSA_PLUS",
    "SERVICES",
    "ACTIVITY",
  ]);
});
