import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { AddressModeService } from "../src/address-mode/address-mode.service.js";

void test("address mode maker cannot approve their own country configuration", async () => {
  const service = new AddressModeService({
    addressModeConfiguration: {
      findUnique: () =>
        Promise.resolve({
          id: "configuration-id",
          countryCode: "ML",
          createdByUserId: "maker-id",
          approvedByUserId: null,
        }),
    },
  } as never);

  await assert.rejects(
    service.approve("configuration-id", "maker-id", "Review required"),
    (error: unknown) => error instanceof ConflictException,
  );
});

void test("address mode publishing requires a distinct maker and approver", async () => {
  const service = new AddressModeService({
    addressModeConfiguration: {
      findUnique: () =>
        Promise.resolve({
          id: "configuration-id",
          countryCode: "ML",
          createdByUserId: "maker-id",
          approvedByUserId: "approver-id",
        }),
    },
  } as never);

  await assert.rejects(
    service.publish("configuration-id", "approver-id", "Publication required"),
    (error: unknown) => error instanceof ConflictException,
  );
});
