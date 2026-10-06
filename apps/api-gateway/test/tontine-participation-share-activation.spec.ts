import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("a configured participation share blocks the legacy member-only activation calendar", async () => {
  const prisma = {
    tontine: {
      findFirst: () => Promise.resolve({
        id: "tontine-id", status: "DRAFT", rotationMethod: "FIXED_ORDER", members: [{ id: "member-id", userId: "creator-id" }],
        participationShares: [{ publicReference: "tns_reference", status: "ACTIVE" }], startDate: new Date("2030-01-01T00:00:00.000Z"),
      }),
    },
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  await assert.rejects(service.start("creator-id", "tnt_reference"), /dedicated share-aware calendar/);
});
