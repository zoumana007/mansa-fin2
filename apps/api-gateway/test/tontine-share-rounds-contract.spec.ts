import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("round history requests the share beneficiary and its allocation metadata", async () => {
  let roundQuery: unknown;
  const prisma = {
    tontine: { findFirst: () => Promise.resolve({ id: "tontine-id" }) },
    tontineRound: { findMany: (query: unknown) => { roundQuery = query; return Promise.resolve([]); } },
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);
  await service.rounds("member-id", "tnt_reference");
  assert.equal(JSON.stringify(roundQuery).includes("beneficiaryParticipationShare"), true);
  assert.equal(JSON.stringify(roundQuery).includes("allocationBps"), true);
  assert.equal(JSON.stringify(roundQuery).includes("beneficiaryAllocationSnapshot"), true);
});
