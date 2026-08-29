import assert from "node:assert/strict";
import test from "node:test";
import { listMerchantPaymentReceipts } from "../src/api/merchant-activity";

const session = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test",
  merchant: {
    id: "merchant-id",
    publicReference: "mrc_boutique",
    tradeName: "Boutique A",
    status: "ACTIVE",
    kybStatus: "APPROVED",
    currencyCode: "XOF",
  },
};

void test("MANSA Pro keeps only receipts owned by the active merchant space", async () => {
  let authorization: string | null = null;
  const fetcher: typeof fetch = (_input, init) => {
    authorization = new Headers(init?.headers).get("authorization");
    return Promise.resolve(
      Response.json([
        receipt("receipt-one", "mrc_boutique"),
        receipt("receipt-other", "mrc_other"),
      ]),
    );
  };
  const receipts = await listMerchantPaymentReceipts(session, fetcher);
  assert.equal(authorization, "Bearer access-token");
  assert.deepEqual(
    receipts.map(({ id }) => id),
    ["receipt-one"],
  );
});

function receipt(id: string, merchantReference: string) {
  return {
    id,
    reference: `rcp_${id}`,
    paymentReference: `pay_${id}`,
    paymentType: "QR",
    paymentStatus: "COMPLETED",
    merchant: { reference: merchantReference, tradeName: "Boutique" },
    payerMasked: "A** C*****",
    amount: "1000",
    feeAmount: "0",
    totalAmount: "1000",
    currencyCode: "XOF",
    status: "ISSUED",
    issuedAt: "2026-08-29T12:00:00.000Z",
    supportReference: `rcp_${id}`,
  };
}
