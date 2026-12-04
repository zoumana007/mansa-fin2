import assert from "node:assert/strict";
import test from "node:test";
import { parsePaymentRequestLink, paymentRequestLink } from "../src/api/payment-request-link";

void test("shared QR and link use one canonical reference, without accepting foreign URLs or URL parameters", () => {
  const reference = `cpr_${"a".repeat(32)}`;
  const link = paymentRequestLink(reference);
  assert.equal(link, `mansa://request/${reference}`);
  assert.equal(parsePaymentRequestLink(` ${link} `), reference);
  assert.equal(parsePaymentRequestLink(reference), reference);
  for (const invalid of [
    `${link}?token=ignored`,
    `${link}/extra`,
    `https://mansa.test/request/${reference}`,
  ]) {
    assert.equal(parsePaymentRequestLink(invalid), null);
  }
});
