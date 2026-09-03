import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const screenUrl = new URL("../src/screens/ProMerchantOrdersScreen.tsx", import.meta.url);

void test("MANSA Pro exposes an auditable return decision queue", async () => {
  const source = await readFile(screenUrl, "utf8");
  assert.match(source, /listMerchantOrderReturns/);
  assert.match(source, /Promise\.all/);
  assert.match(source, /decideMerchantOrderReturn/);
  assert.match(source, /Cette décision sera auditée/);
  assert.match(source, /style: targetStatus === "REJECTED" \? "destructive" : "default"/);
  assert.match(source, /request\.status !== "REQUESTED"/);
});
