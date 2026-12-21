import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";
import { financialRequestFingerprint } from "../src/database/financial-idempotency.js";

void test("expense collection requires a header key and empty body before database access", async () => {
  const service = new TransferService({} as never, {} as never);
  await assert.rejects(
    service.sendExpenseShareParticipantRequestIdempotent("exp_ref", "part", "user", undefined),
    BadRequestException,
  );
  await assert.rejects(
    service.sendExpenseShareParticipantRequestIdempotent("exp_ref", "part", "user", "send-key", {
      amount: "100",
    }),
    BadRequestException,
  );
});

void test("cached expense sends recheck ownership, open/pending state and recipient eligibility", async () => {
  const owner = "00000000-0000-4000-8000-000000000001";
  let open = true;
  let target: string | null = "recipient";
  let transactions = 0;
  const result = { id: "part", paymentRequestPublicReference: "cpr_ref", status: "PENDING" };
  const tx = {
    $executeRaw: () => Promise.resolve(0),
    $queryRaw: () =>
      Promise.resolve([
        {
          state: "COMPLETED",
          response_status: 201,
          response_body: result,
          request_hash: financialRequestFingerprint({
            publicReference: "exp_ref",
            participantId: "part",
            environment: "test",
          }),
        },
      ]),
  };
  const service = new TransferService(
    {
      expenseShare: {
        findFirst: (query: {
          where: { creatorUserId: string; status: string };
          include: { participants: { where: { status: string } } };
        }) => {
          assert.equal(query.where.status, "OPEN");
          assert.equal(query.include.participants.where.status, "PENDING");
          return Promise.resolve(
            open && query.where.creatorUserId === owner
              ? { environment: "test", participants: [{ userId: target }] }
              : null,
          );
        },
      },
      $transaction: (operation: (database: unknown) => Promise<unknown>) => {
        transactions++;
        return operation(tx);
      },
    } as never,
    {} as never,
  );
  const send = (userId = owner) =>
    service.sendExpenseShareParticipantRequestIdempotent("exp_ref", "part", userId, "send-key");
  assert.deepEqual(await send(), result);
  await assert.rejects(send("other"), NotFoundException);
  target = null;
  await assert.rejects(send(), ConflictException);
  target = owner;
  await assert.rejects(send(), ConflictException);
  open = false;
  await assert.rejects(send(), NotFoundException);
  assert.equal(transactions, 1);
});
