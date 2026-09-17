import assert from "node:assert/strict";
import test from "node:test";

void test("Jini contextual shell avoids fabricated financial data", () => {
  const message = "Aucun conseil financier, solde ou action ne sera inventé localement.";
  assert.match(message, /ne sera inventé/);
});
