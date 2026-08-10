import assert from "node:assert/strict";
import test from "node:test";
import {
  hashMerchantQrNonce,
  signMerchantQr,
  verifyMerchantQr,
} from "../src/merchant/merchant-qr.js";

const payload = {
  version: 1 as const,
  qrReference: "mqr_test",
  merchantReference: "mrc_test",
  transactionReference: "sale-0001",
  amount: "1000",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  expiresAt: "2026-08-10T12:00:00.000Z",
  nonce: "nonce-value",
};
const secret = "merchant-qr-test-secret".padEnd(32, "-");
void test("merchant QR signature preserves the complete payment payload", () => {
  assert.deepEqual(verifyMerchantQr(signMerchantQr(payload, secret), secret), payload);
});
void test("merchant QR rejects tampering and hashes its anti-replay nonce", () => {
  const token = signMerchantQr(payload, secret);
  assert.equal(verifyMerchantQr(`${token}x`, secret), null);
  assert.match(hashMerchantQrNonce(payload.nonce), /^[a-f0-9]{64}$/);
});
void test("merchant QR rejects a signed payload with missing fields", () => {
  const incomplete = { ...payload, nonce: undefined } as unknown as typeof payload;
  assert.equal(verifyMerchantQr(signMerchantQr(incomplete, secret), secret), null);
});
