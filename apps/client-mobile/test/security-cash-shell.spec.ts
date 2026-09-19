import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const securityUrl = new URL("../src/screens/SecurityCenterScreen.tsx", import.meta.url);
const cashUrl = new URL("../src/screens/CashNetworkScreen.tsx", import.meta.url);

void test("security center keeps live authenticated data and accessible destructive actions", async () => {
  const source = await readFile(securityUrl, "utf8");
  assert.match(source, /clientSpaceThemes\.home/);
  assert.match(source, /MotionPressable/);
  assert.match(source, /Les données de sécurité ne sont pas affichées depuis un cache local/);
  assert.match(source, /revokeAllSecuritySessions/);
  assert.match(source, /Alert\.alert/);
});

void test("cash network keeps server quotes and verifiable receipts inside its services shell", async () => {
  const source = await readFile(cashUrl, "utf8");
  assert.match(source, /clientSpaceThemes\.services/);
  assert.match(source, /quoteClientCashFee/);
  assert.match(source, /buildCashReceiptShareMessage/);
  assert.match(source, /Aucun inventaire DAB Client vérifié/);
  assert.match(source, /MotionPressable/);
});
