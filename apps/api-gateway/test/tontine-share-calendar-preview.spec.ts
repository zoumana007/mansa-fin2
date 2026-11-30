import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("the share calendar preview exposes exact per-member obligations", async () => {
  const prisma = {
    tontine: {
      findFirst: () =>
        Promise.resolve({
          contributionAmount: 10_000n,
          currencyCode: "XOF",
          participationShares: [
            {
              publicReference: "tns_one",
              holders: [
                { memberId: "amina", allocationBps: 5_000 },
                { memberId: "fatou", allocationBps: 5_000 },
              ],
            },
          ],
        }),
    },
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);
  const preview = await service.participationShareCalendarPreview("member-id", "tnt_reference");
  assert.equal(preview.grossAmountPerRound, 10_000n);
  assert.deepEqual(preview.contributionByMember, [
    { memberId: "amina", amountBase: 5_000n },
    { memberId: "fatou", amountBase: 5_000n },
  ]);
});
