import assert from "node:assert/strict";
import test from "node:test";
import { readTransferHistory } from "../src/services/transfer-history";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  payerWalletId: "wallet",
};
const isReceipts = (url: RequestInfo | URL) =>
  (typeof url === "string" ? url : url instanceof URL ? url.href : url.url).endsWith("/receipts");

void test("history still returns transfers when receipts are unavailable", async () => {
  const transfers = [{ id: "transfer", status: "COMPLETED" }];
  const history = await readTransferHistory(session, (url) =>
    Promise.resolve(
      isReceipts(url) ? Response.json({}, { status: 503 }) : Response.json(transfers),
    ),
  );
  assert.deepEqual(history, { transfers, receipts: null });
});

void test("history distinguishes an empty successful list from invalid data", async () => {
  const history = await readTransferHistory(session, (url) =>
    Promise.resolve(Response.json(isReceipts(url) ? [] : {})),
  );
  assert.deepEqual(history, { transfers: null, receipts: [] });
});
