import assert from "node:assert/strict";
import test from "node:test";
import {
  parseIncomingPaymentRequestUrl,
  parsePaymentRequestLink,
  paymentRequestLink,
} from "../src/api/payment-request-link";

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

void test("native routing handles only the payment request scheme and path", () => {
  const reference = `cpr_${"b".repeat(32)}`;
  assert.equal(parseIncomingPaymentRequestUrl(`mansa://request/${reference}`), reference);
  for (const invalid of [
    reference,
    `mansa://transfer/${reference}`,
    `mansa://request/${reference}#extra`,
    `https://example.test/request/${reference}`,
  ])
    assert.equal(parseIncomingPaymentRequestUrl(invalid), null);
});
