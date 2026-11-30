import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("round history requests the share beneficiary and its allocation metadata", async () => {
  let roundQuery: unknown;
  const prisma = {
    tontine: { findFirst: () => Promise.resolve({ id: "tontine-id" }) },
    tontineRound: {
      findMany: (query: unknown) => {
        roundQuery = query;
        return Promise.resolve([]);
      },
    },
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);
  await service.rounds("member-id", "tnt_reference");
  assert.equal(JSON.stringify(roundQuery).includes("beneficiaryParticipationShare"), true);
  assert.equal(JSON.stringify(roundQuery).includes("allocationBps"), true);
  assert.equal(JSON.stringify(roundQuery).includes("beneficiaryAllocationSnapshot"), true);
});

void test("personal contribution schedule scopes source wallet to the authenticated member", async () => {
  let membershipQuery: unknown;
  let contributionQuery: unknown;
  const prisma = {
    tontineMember: {
      findFirst: (query: unknown) => {
        membershipQuery = query;
        return Promise.resolve({ id: "own-member" });
      },
    },
    tontineContribution: {
      findMany: (query: unknown) => {
        contributionQuery = query;
        return Promise.resolve([]);
      },
    },
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);
  await service.contributionSchedule("own-user", "tnt_reference");
  assert.deepEqual(membershipQuery, {
    where: { userId: "own-user", tontine: { publicReference: "tnt_reference" } },
    select: { id: true },
  });
  assert.equal((contributionQuery as { where: { memberId: string } }).where.memberId, "own-member");
  assert.equal(
    (contributionQuery as { select: { sourceWalletId: boolean } }).select.sourceWalletId,
    true,
  );
});
