import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ProfileService } from "../src/profile/profile.service.js";

void test("address updates are owner-scoped before any write", async () => {
  const service = new ProfileService(
    {
      $transaction: (callback: (database: unknown) => unknown) =>
        Promise.resolve(
          callback({
            clientAddress: { findFirst: () => Promise.resolve(null) },
          }),
        ),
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
      $transaction: (callback: (database: unknown) => unknown) =>
        Promise.resolve(
          callback({
            clientAddress: {
              findFirst: () => Promise.resolve({ locationPoint: { id: "point-id" } }),
            },
            locationPoint: { delete: () => Promise.resolve(undefined) },
            clientAddressAudit: { create: () => Promise.resolve(undefined) },
          }),
        ),
    } as never,
    {} as never,
  );
  assert.deepEqual(await service.removeAddressLocation("address-id", "owner-id"), {
    removed: true,
  });
});

void test("a map pin is rejected unless the published country mode explicitly enables it", async () => {
  const service = new ProfileService(
    {} as never,
    {} as never,
    {
      getPublished: () => Promise.resolve({ mapSelectionEnabled: false, mapStyleUrl: null }),
    } as never,
  );
  await assert.rejects(
    service.createAddress(
      {
        label: "Domicile",
        recipientName: "Awa Traoré",
        city: "Bamako",
        countryCode: "ML",
        location: { latitude: 12.6392, longitude: -8.0029 },
      },
      "user-id",
    ),
    (error: unknown) => error instanceof BadRequestException,
  );
});
