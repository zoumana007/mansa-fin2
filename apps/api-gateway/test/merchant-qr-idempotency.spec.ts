/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { MerchantService } from "../src/merchant/merchant.service.js";

const input = { amount: "1000", transactionReference: "sale-0001", expirationSeconds: 120 };
const requestHash = createHash("sha256")
  .update(JSON.stringify([input.amount, input.expirationSeconds]))
  .digest("hex");
const merchant = {
  id: "merchant-id",
  publicReference: "mrc_reference",
  status: "ACTIVE",
  kybStatus: "APPROVED",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
};
const qr = {
  publicReference: "mqr_reference",
  merchantProfileId: merchant.id,
  transactionReference: input.transactionReference,
  requestHash,
  amount: 1000n,
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  expiresAt: new Date("2090-01-01T00:00:00.000Z"),
};

function serviceFor(existing: typeof qr) {
  const database = {
    merchantProfile: { findUnique: () => Promise.resolve(merchant) },
    merchantQrCode: { findUnique: () => Promise.resolve(existing) },
  };
  return new MerchantService(
    {
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
    } as never,
    { get: () => "merchant-qr-test-secret".padEnd(32, "-") } as never,
  );
}

test("merchant QR replay returns the same signed payload without a second write", async () => {
  const service = serviceFor(qr);
  const first = await service.createDynamicQr(input, "user-a");
  const replay = await service.createDynamicQr(input, "user-a");
  assert.equal(replay.qrReference, first.qrReference);
  assert.equal(replay.qrPayload, first.qrPayload);
  assert.equal(replay.expiresAt.toISOString(), qr.expiresAt.toISOString());
});

test("merchant QR replay rejects a changed economic request", async () => {
  await assert.rejects(
    serviceFor(qr).createDynamicQr({ ...input, amount: "2000" }, "user-a"),
    ConflictException,
  );
});
