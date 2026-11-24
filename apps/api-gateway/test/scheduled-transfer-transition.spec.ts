import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";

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
