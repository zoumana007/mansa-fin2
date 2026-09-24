import assert from "node:assert/strict";
import test from "node:test";
import { NotFoundException } from "@nestjs/common";
import { ProfileService } from "../src/profile/profile.service.js";

void test("address updates are owner-scoped before any write", async () => {
  const service = new ProfileService(
    {
      $transaction: async (callback: (database: unknown) => unknown) =>
        callback({
          clientAddress: { findFirst: async () => null },
        }),
    } as never,
    {} as never,
  );
  await assert.rejects(
    service.updateAddress("address-id", { label: "Maison" }, "other-user-id"),
    (error: unknown) => error instanceof NotFoundException,
  );
});

void test("a client can remove only its own stored map pin", async () => {
  const service = new ProfileService(
    {
      $transaction: async (callback: (database: unknown) => unknown) =>
        callback({
          clientAddress: {
            findFirst: async () => ({ locationPoint: { id: "point-id" } }),
          },
          locationPoint: { delete: async () => undefined },
          clientAddressAudit: { create: async () => undefined },
        }),
    } as never,
    {} as never,
  );
  assert.deepEqual(await service.removeAddressLocation("address-id", "owner-id"), { removed: true });
});
