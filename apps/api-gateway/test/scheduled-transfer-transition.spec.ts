import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("an existing scheduled transfer replays after its date while a new past command is rejected", async () => {
  const input = {
    senderWalletId: "wallet",
    recipientHandle: "recipient",
    amount: "500",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "sandbox",
    idempotencyKey: "original-key",
    frequency: "ONCE" as const,
    firstExecutionAt: "2020-01-01T00:00:00.000Z",
  };
  const row = {
    publicReference: "str_existing",
    amount: 500n,
    status: "COMPLETED",
    requestHash: createHash("sha256")
      .update(
        JSON.stringify([
          "wallet",
          "recipient",
          "500",
          "XOF",
          "ML",
          "sandbox",
          null,
          "ONCE",
          input.firstExecutionAt,
          null,
          null,
          null,
        ]),
      )
      .digest("hex"),
  };
  const service = new TransferService(
    {
      scheduledTransfer: {
        findUnique: ({
          where,
        }: {
          where: {
            environment_ownerUserId_idempotencyKey: { idempotencyKey: string; ownerUserId: string };
          };
        }) =>
          Promise.resolve(
            where.environment_ownerUserId_idempotencyKey.idempotencyKey === input.idempotencyKey &&
              where.environment_ownerUserId_idempotencyKey.ownerUserId === "owner"
              ? row
              : null,
          ),
      },
    } as never,
    {} as never,
  );
  const replay = await service.createScheduled(input, "owner");
  assert.equal(replay.publicReference, "str_existing");
  assert.equal(replay.status, "COMPLETED");
  await assert.rejects(
    service.createScheduled({ ...input, amount: "501" }, "owner"),
    ConflictException,
  );
  await assert.rejects(service.createScheduled(input, "other"), BadRequestException);
  await assert.rejects(
    service.createScheduled({ ...input, idempotencyKey: "new-key" }, "owner"),
    BadRequestException,
  );
});

void test("schedule transition compares the previous status and cannot overwrite a concurrent change", async () => {
  const row = { id: "id", status: "ACTIVE", amount: 500n };
  let update: unknown;
  const service = new TransferService(
    {
      scheduledTransfer: {
        findFirst: () => Promise.resolve(row),
        updateManyAndReturn: (query: unknown) => {
          update = query;
          return Promise.resolve([]);
        },
      },
    } as never,
    {} as never,
  );
  await assert.rejects(
    service.transitionScheduled("reference", "owner", "PAUSED"),
    ConflictException,
  );
  assert.deepEqual(update, {
    where: { id: "id", ownerUserId: "owner", status: "ACTIVE" },
    data: { status: "PAUSED" },
  });
  row.status = "CANCELLED";
  const alreadyCancelled = await service.transitionScheduled("reference", "owner", "CANCELLED");
  assert.equal(alreadyCancelled.status, "CANCELLED");
  await assert.rejects(
    service.transitionScheduled("reference", "owner", "ACTIVE"),
    ConflictException,
  );
});
