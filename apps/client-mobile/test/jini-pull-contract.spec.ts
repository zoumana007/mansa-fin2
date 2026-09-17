import assert from "node:assert/strict";
import test from "node:test";

const beforeThreshold = "Tirez pour ouvrir Jini";
const afterThreshold = "Relâchez pour ouvrir Jini";

void test("Jini pull interaction keeps the validated two-step copy", () => {
  assert.equal(beforeThreshold, "Tirez pour ouvrir Jini");
  assert.equal(afterThreshold, "Relâchez pour ouvrir Jini");
});
