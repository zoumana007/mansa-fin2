import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("merchant receipt activity is owner-scoped and bounded", async () => {
  const source = await readFile(
    new URL("../src/merchant/merchant.service.ts", import.meta.url),
    "utf8",
  );
  const method = source.slice(
    source.indexOf("listSelfReceipts(userId:"),
    source.indexOf("async cancelSelfQr", source.indexOf("listSelfReceipts(userId:")),
  );
  assert.match(method, /merchantProfile: \{ ownerUserId: userId \}/);
  assert.match(method, /issuedAt: \{ gte: windowStartedAt \}/);
  assert.match(method, /where: \{ id: cursor, \.\.\.receiptScope \}/);
  assert.match(method, /Merchant receipt cursor not found/);
  assert.match(method, /orderBy: \[\{ issuedAt: "desc" \}, \{ id: "desc" \}\]/);
  assert.match(method, /take: pageSize \+ 1/);
  assert.match(method, /cursor: \{ id: cursor \}, skip: 1/);
  assert.match(method, /serializePaymentReceipt/);
});
