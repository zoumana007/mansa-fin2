import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException } from "@nestjs/common";
import { NotificationService } from "../src/notification/notification.service.js";

void test("mandatory notification categories cannot be disabled by the client", async () => {
  const service = new NotificationService({ $transaction: async () => null } as never);
  await assert.rejects(
    service.updatePreference("user-id", { category: "SECURITY", channel: "PUSH", enabled: false }),
    (error: unknown) => error instanceof BadRequestException,
  );
});
