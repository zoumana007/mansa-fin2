import assert from "node:assert/strict";
import test from "node:test";
import { operationReceiptPdfRequest } from "../src/api/operation-receipt-pdf";
const session = {
  apiBaseUrl: "https://api.test",
  accessToken: "private",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};
const id = "22222222-2222-4222-8222-222222222222";
void test("receipt PDF destination stays on the authenticated API and file names cannot escape storage", () => {
  assert.equal(
    operationReceiptPdfRequest(session, "PAYMENT", id).url,
    `https://api.test/v1/payments/me/receipts/${id}/pdf`,
  );
  assert.equal(
    operationReceiptPdfRequest(session, "TRANSFER", id).url,
    `https://api.test/v1/transfers/me/receipts/${id}/pdf`,
  );
  for (const invalid of ["../private", "id?token=x", "https://evil.test", ""])
    assert.throws(() => operationReceiptPdfRequest(session, "PAYMENT", invalid));
  assert.throws(() =>
    operationReceiptPdfRequest(
      { ...session, apiBaseUrl: "https://user:password@api.test" },
      "PAYMENT",
      id,
    ),
  );
  assert.equal(Object.isFrozen(operationReceiptPdfRequest(session, "PAYMENT", id)), true);
});
