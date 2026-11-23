import assert from "node:assert/strict";
import test from "node:test";
import { readOperationReceiptPreview } from "../src/services/operation-receipt-preview";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "token",
};
const id = "11111111-1111-4111-8111-111111111111";

void test("receipt preview reads the exact private receipt for each rail", async () => {
  for (const kind of ["PAYMENT", "TRANSFER"] as const) {
    const expected = {
      kind,
      id,
      reference: "receipt-reference",
      operationReference: "operation-reference",
      amount: "9007199254740993",
      currencyCode: "XOF",
    };
    const payload = {
      ...expected,
      status: "ISSUED",
      [kind === "PAYMENT" ? "paymentReference" : "transferReference"]: expected.operationReference,
    };
    const result = await readOperationReceiptPreview(session, expected, (url, init) => {
      assert.equal(
        url,
        `https://api.mansa.test/v1/${kind === "PAYMENT" ? "payments" : "transfers"}/me/receipts/${id}`,
      );
      assert.ok(init);
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer token");
      assert.equal(init.cache, "no-store");
      assert.equal(init.redirect, "error");
      return Promise.resolve(Response.json(payload));
    });
    assert.equal(result.kind, kind);
    assert.equal(result.value.amount, expected.amount);
    for (const mismatch of [
      { id: "wrong" },
      { status: "PENDING" },
      { amount: "9007199254740992" },
      { reference: "other" },
      { [kind === "PAYMENT" ? "paymentReference" : "transferReference"]: "wrong" },
    ]) {
      await assert.rejects(
        readOperationReceiptPreview(session, expected, () =>
          Promise.resolve(Response.json({ ...payload, ...mismatch })),
        ),
      );
    }
  }
});
