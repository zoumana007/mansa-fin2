import assert from "node:assert/strict";
import test from "node:test";
import {
  isValidInvoicePdfDownload,
  subscriptionInvoicePdfUrl,
} from "../src/api/subscription-invoice-pdf";

void test("invoices reject insecure bases and ambiguous reference segments", () => {
  const session = {
    apiBaseUrl: "https://api.mansa.test",
    accessToken: "fixture",
    payerWalletId: "wallet",
  };
  for (const reference of ["", ".", ".."])
    assert.throws(() => subscriptionInvoicePdfUrl(session, reference), /Référence/);
  assert.throws(
    () => subscriptionInvoicePdfUrl({ ...session, apiBaseUrl: "http://api.mansa.test" }, "invoice"),
    /Destination/,
  );
});

void test("invoice download requires a complete PDF response before sharing", () => {
  assert.equal(
    isValidInvoicePdfDownload(
      200,
      { "Content-Type": "application/pdf; charset=binary" },
      "JVBERi0=",
    ),
    true,
  );
  assert.equal(
    isValidInvoicePdfDownload(401, { "content-type": "application/pdf" }, "JVBERi0="),
    false,
  );
  assert.equal(
    isValidInvoicePdfDownload(206, { "content-type": "application/pdf" }, "JVBERi0="),
    false,
  );
  assert.equal(
    isValidInvoicePdfDownload(200, { "content-type": "application/json" }, "JVBERi0="),
    false,
  );
  assert.equal(
    isValidInvoicePdfDownload(200, { "content-type": "application/pdf" }, "eyJlcnI="),
    false,
  );
  assert.equal(isValidInvoicePdfDownload(200, {}, ""), false);
});
