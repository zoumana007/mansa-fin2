import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";
import { CreateMansaTransferDto } from "../src/transfer/dto/transfer.dto.js";

void test("acceptance requires matching header and body keys before database access", async () => {
  const service = new TransferService({} as never, {} as never);
  const input = {
    payerWalletId: "00000000-0000-4000-8000-000000000001",
    pricingRuleId: "00000000-0000-4000-8000-000000000002",
    idempotencyKey: "accept-request-key",
  };
  await assert.rejects(
    service.acceptClientPaymentRequestIdempotent("cpr_test", input, "user", undefined),
    BadRequestException,
  );
  await assert.rejects(
    service.acceptClientPaymentRequestIdempotent("cpr_test", input, "user", "different-key"),
    ConflictException,
  );
});

void test("absent optional DTO fields do not prevent reaching the transaction", async () => {
  const marker = new Error("Reached transaction");
  const service = new TransferService(
    {
      $transaction: () => {
        throw marker;
      },
    } as never,
    {} as never,
  );
  const input = Object.assign(new CreateMansaTransferDto(), {
    senderWalletId: "00000000-0000-4000-8000-000000000001",
    recipientHandle: "recipient",
    amount: "10",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    idempotencyKey: "transfer-test-key",
  });
  await assert.rejects(
    service.createMansaIdempotent(
      input,
      "00000000-0000-4000-8000-000000000002",
      input.idempotencyKey,
    ),
    (error) => error === marker,
  );
});

void test("transfer header is required and must match its business key before database access", async () => {
  const service = new TransferService({} as never, {} as never);
  const input = {
    senderWalletId: "00000000-0000-4000-8000-000000000001",
    recipientHandle: "recipient",
    amount: "10",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    idempotencyKey: "transfer-test-key",
  };
  await assert.rejects(
    service.createMansaIdempotent(input, "user", undefined),
    BadRequestException,
  );
  await assert.rejects(
    service.createMansaIdempotent(input, "user", "different-key"),
    ConflictException,
  );
});
