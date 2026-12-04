import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("creation replay after expiry returns the same expired reference without creating another request", async () => {
  const input = {
    amount: "1000",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX" as const,
    expiresAt: "2020-01-01T00:00:00.000Z",
    idempotencyKey: "original-key",
  };
  const requestHash = createHash("sha256")
    .update(JSON.stringify([null, "1000", "XOF", "ML", "SANDBOX", input.expiresAt, null, null, 1]))
    .digest("hex");
  const item = {
    requesterUserId: "requester",
    requestHash,
    publicReference: "cpr_existing",
    status: "ACTIVE",
    expiresAt: new Date(input.expiresAt),
    amount: 1000n,
  };
  const service = new TransferService(
    {
      clientPaymentRequest: {
        findUnique: ({
          where,
        }: {
          where: {
            environment_requesterUserId_idempotencyKey: {
              idempotencyKey: string;
              requesterUserId: string;
            };
          };
        }) =>
          Promise.resolve(
            where.environment_requesterUserId_idempotencyKey.idempotencyKey ===
              input.idempotencyKey &&
              where.environment_requesterUserId_idempotencyKey.requesterUserId ===
                item.requesterUserId
              ? item
              : null,
          ),
      },
    } as never,
    {} as never,
  );
  const result = await service.createClientPaymentRequest(input, "requester");
  assert.equal(result.publicReference, item.publicReference);
  await assert.rejects(
    service.createClientPaymentRequest(input, "requester", "expected-member"),
    /different recipient/u,
  );
  assert.equal(result.status, "EXPIRED");
  const lookup = await service.reconcileClientPaymentRequest(input, "requester");
  assert.ok(lookup.request);
  assert.equal(lookup.request.publicReference, item.publicReference);
  assert.equal(lookup.request.status, "EXPIRED");
  assert.equal("requestHash" in lookup.request, false);
  assert.equal("requesterUserId" in lookup.request, false);
  assert.deepEqual(await service.reconcileClientPaymentRequest(input, "other-user"), {
    request: null,
  });
  assert.deepEqual(
    await service.reconcileClientPaymentRequest(
      { ...input, idempotencyKey: "new-key" },
      "requester",
    ),
    { request: null },
  );
  await assert.rejects(
    service.reconcileClientPaymentRequest({ ...input, amount: "1001" }, "requester"),
    ConflictException,
  );
  await assert.rejects(
    service.createClientPaymentRequest({ ...input, amount: "1001" }, "requester"),
    ConflictException,
  );
  await assert.rejects(
    service.createClientPaymentRequest({ ...input, idempotencyKey: "new-key" }, "requester"),
    BadRequestException,
  );
});

void test("accepted requests replay the original payer and audited quote without another debit", async () => {
  let reads = 0;
  const input = {
    payerWalletId: "wallet-a",
    idempotencyKey: "original-key",
    pricingRuleId: "pricing-a",
    amount: "1000",
    expectedTotalDebit: "1010",
  };
  const item = {
    id: "request-id",
    publicReference: "cpr_x",
    amount: null,
    status: "ACCEPTED",
    expiresAt: new Date("2020-01-01"),
    acceptedPayment: {
      status: "COMPLETED",
      initiatedByUserId: "payer-a",
      payerWalletId: "wallet-a",
      idempotencyKey: "client-payment-request:request-id:original-key",
      amount: 1000n,
      feeAmount: 10n,
      currencyCode: "XOF",
      publicReference: "pay_confirmed",
      completedAt: new Date("2019-12-31T09:00:00Z"),
      ledgerTransactionId: "ledger-posted",
      transfer: {
        status: "COMPLETED",
        publicReference: "trf_confirmed",
        amount: 1000n,
        currencyCode: "XOF",
        receipt: { id: "receipt-id", publicReference: "trr_confirmed", status: "ISSUED" },
      },
    },
    requester: {},
  };
  const db = {
    clientPaymentRequest: { findUnique: () => Promise.resolve(item) },
    clientPaymentRequestAudit: {
      findFirst: () => {
        reads++;
        return Promise.resolve({ details: { pricingRuleId: "pricing-a", totalDebit: "1010" } });
      },
    },
  };
  const prisma = {
    $transaction: <T>(callback: (transaction: typeof db) => Promise<T>) => callback(db),
  };
  const service = new TransferService(prisma as never, {} as never);
  const accepted = await service.acceptClientPaymentRequest(item.publicReference, input, "payer-a");
  assert.equal(accepted.status, "ACCEPTED");
  assert.equal("acceptedPayment" in accepted, false);
  assert.deepEqual(accepted.receipt, {
    id: "receipt-id",
    reference: "trr_confirmed",
    operationReference: "trf_confirmed",
    amount: "1000",
    currencyCode: "XOF",
  });
  assert.deepEqual(accepted.confirmation, {
    paymentReference: "pay_confirmed",
    amount: "1000",
    feesAndTaxes: "10",
    totalDebit: "1010",
    currencyCode: "XOF",
    completedAt: "2019-12-31T09:00:00.000Z",
  });
  await assert.rejects(
    service.acceptClientPaymentRequest(item.publicReference, input, "payer-b"),
    ConflictException,
  );
  await assert.rejects(
    service.acceptClientPaymentRequest(
      item.publicReference,
      { ...input, expectedTotalDebit: "1011" },
      "payer-a",
    ),
    ConflictException,
  );
  await assert.rejects(
    service.acceptClientPaymentRequest(
      item.publicReference,
      { ...input, idempotencyKey: "different-key" },
      "payer-a",
    ),
    ConflictException,
  );
  assert.equal(reads, 2);
});
