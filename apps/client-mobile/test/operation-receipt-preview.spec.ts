import assert from "node:assert/strict";
import test from "node:test";
import { readOperationReceiptPreview } from "../src/services/operation-receipt-preview";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "token",
};
const id = "11111111-1111-4111-8111-111111111111";

void test("preview freezes operation identity and rejects an unsafe destination before fetching", async () => {
  const expected = {
    kind: "PAYMENT" as const,
    id,
    reference: "receipt-reference",
    operationReference: "operation-reference",
    currencyCode: "XOF",
  };
  let requests = 0;
  const fetcher: typeof fetch = (_url, init) => {
    requests++;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer token");
    return Promise.resolve(
      Response.json({
        id,
        status: "ISSUED",
        currencyCode: "XOF",
        reference: "receipt-reference",
        paymentReference: "operation-reference",
      }),
    );
  };
  await assert.rejects(
    readOperationReceiptPreview(
      { ...session, apiBaseUrl: "http://api.mansa.test" },
      expected,
      fetcher,
    ),
    /Destination/,
  );
  assert.equal(requests, 0);
  const runtime = { ...session };
  const pending = readOperationReceiptPreview(runtime, expected, fetcher);
  runtime.accessToken = "changed";
  expected.reference = "other";
  assert.equal((await pending).value.reference, "receipt-reference");
});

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

void test("history validates receipt identity without comparing net ledger and gross operation amounts", async () => {
  const expected = {
    kind: "TRANSFER" as const,
    id,
    reference: "receipt-reference",
    operationReference: "operation-reference",
    currencyCode: "XOF",
  };
  const payload = {
    id,
    reference: expected.reference,
    transferReference: expected.operationReference,
    amount: "5000",
    currencyCode: "XOF",
    status: "ISSUED",
  };
  const get =
    (value: typeof payload): typeof fetch =>
    () =>
      Promise.resolve(Response.json(value));
  assert.equal(
    (await readOperationReceiptPreview(session, expected, get(payload))).value.amount,
    "5000",
  );
  await assert.rejects(
    readOperationReceiptPreview(session, expected, get({ ...payload, currencyCode: "EUR" })),
  );
  await assert.rejects(
    readOperationReceiptPreview(session, expected, get({ ...payload, transferReference: "other" })),
  );
});
